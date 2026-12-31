"""Decodes the FLAC data inside a .chd: 16-bit stereo, without the header a .flac file has.

chdman uses FLAC for music, but also for some other data. Follows RFC 9639.
"""

from .bits import Bits

SYNC = 0b11111111111110
BLOCK_SIZES = {1: 192, **{code: 144 << code for code in range(2, 6)}, **{code: 1 << code for code in range(8, 16)}}
FIXED_PREDICTORS = ((), (1,), (2, -1), (3, -3, 1), (4, -6, 4, -1))
LEFT_SIDE, SIDE_RIGHT, MID_SIDE = 8, 9, 10


def decode(data: bytes, size: int) -> bytes:
    """Gives `size` bytes of samples, left and right in turn, each with its high byte first."""
    bits = Bits(data)
    result = bytearray()
    while len(result) < size:
        for left, right in zip(*_frame(bits), strict=True):
            result += (left & 0xFFFF).to_bytes(2, "big") + (right & 0xFFFF).to_bytes(2, "big")
    return bytes(result[:size])


def _frame(bits: Bits) -> tuple[list[int], list[int]]:
    if bits.read(14) != SYNC:
        raise ValueError("FLAC frame")
    bits.read(2)
    size_code, rate_code = bits.read(4), bits.read(4)
    channels = bits.read(4)
    bits.read(4)
    first = bits.read(8)  # the frame's number, written like a UTF-8 character
    for _ in range(max(0, 7 - (first ^ 0xFF).bit_length())):
        bits.read(8)
    size = bits.read(8 * (size_code - 5)) + 1 if size_code in (6, 7) else BLOCK_SIZES.get(size_code, 0)
    bits.read({12: 8, 13: 16, 14: 16}.get(rate_code, 0))
    bits.read(8)  # a checksum
    if not size or channels not in (1, LEFT_SIDE, SIDE_RIGHT, MID_SIDE):
        raise ValueError("FLAC frame")

    # What tells the two channels apart needs one bit more than a sample.
    one = _channel(bits, size, 17 if channels == SIDE_RIGHT else 16)
    two = _channel(bits, size, 17 if channels in (LEFT_SIDE, MID_SIDE) else 16)
    bits.align()
    bits.read(16)  # a checksum

    if channels == LEFT_SIDE:
        return one, [left - side for left, side in zip(one, two, strict=True)]
    if channels == SIDE_RIGHT:
        return [side + right for side, right in zip(one, two, strict=True)], two
    if channels == MID_SIDE:
        sums = [(mid << 1 | side & 1, side) for mid, side in zip(one, two, strict=True)]
        return [(total + side) >> 1 for total, side in sums], [(total - side) >> 1 for total, side in sums]
    return one, two


def _channel(bits: Bits, size: int, width: int) -> list[int]:
    bits.read(1)
    kind = bits.read(6)
    unused = bits.zeros() + 1 if bits.read(1) else 0
    width -= unused
    if kind == 0:
        samples = [bits.signed(width)] * size
    elif kind == 1:
        samples = [bits.signed(width) for _ in range(size)]
    elif 8 <= kind <= 12:
        start = [bits.signed(width) for _ in range(kind - 8)]
        samples = _predicted(bits, size, start, FIXED_PREDICTORS[kind - 8], 0)
    elif kind >= 32:
        start = [bits.signed(width) for _ in range(kind - 31)]
        precision, shift = bits.read(4) + 1, bits.signed(5)
        if shift < 0:
            raise ValueError("FLAC predictor")
        samples = _predicted(bits, size, start, [bits.signed(precision) for _ in start], shift)
    else:
        raise ValueError("FLAC channel")
    return [sample << unused for sample in samples] if unused else samples


def _predicted(
    bits: Bits, size: int, samples: list[int], factors: tuple[int, ...] | list[int], shift: int
) -> list[int]:
    """Each sample is predicted from the ones before it. Only the difference is stored."""
    order = len(factors)
    differences = _differences(bits, size, order)
    if len(differences) != size - order:
        raise ValueError("FLAC frame")
    if not order:
        return differences
    recent = samples[::-1]  # the newest first, like the factors
    for difference in differences:
        sample = difference + (sum(map(int.__mul__, factors, recent)) >> shift)
        samples.append(sample)
        recent.insert(0, sample)
        recent.pop()
    return samples


def _differences(bits: Bits, size: int, order: int) -> list[int]:
    width = 5 if bits.read(2) else 4
    parts = 1 << bits.read(4)
    result: list[int] = []
    for part in range(parts):
        count = size // parts - (0 if part else order)
        low_bits = bits.read(width)
        if low_bits == (1 << width) - 1:  # stored as they are
            low_bits = bits.read(5)
            result += [bits.signed(low_bits) for _ in range(count)]
            continue
        for _ in range(count):
            value = bits.zeros() << low_bits | bits.read(low_bits)
            result.append(value >> 1 ^ -(value & 1))
    return result
