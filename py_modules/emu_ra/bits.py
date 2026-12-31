"""Reads numbers of any number of bits, the highest bit first."""


class Bits:
    def __init__(self, data: bytes) -> None:
        self._data = data
        self._place = 0
        self._buffer = 0
        self._count = 0  # how many bits are in the buffer

    def peek(self, count: int) -> int:
        """The next bits, without moving past them. After the end come zeros, but only a few."""
        while self._count < count:
            if self._place > len(self._data) + 16:
                raise EOFError
            chunk = self._data[self._place : self._place + 8]
            self._buffer = self._buffer << 64 | int.from_bytes(chunk.ljust(8, b"\0"), "big")
            self._count += 64
            self._place += 8
        return self._buffer >> self._count - count

    def skip(self, count: int) -> None:
        self._count -= count
        self._buffer &= (1 << self._count) - 1

    def read(self, count: int) -> int:
        value = self.peek(count)
        self.skip(count)
        return value

    def signed(self, count: int) -> int:
        value = self.read(count)
        return value - (1 << count) if count and value >> count - 1 else value

    def zeros(self) -> int:
        """How many zeros come before the next one, moving past both."""
        zeros = 0
        while not (ahead := self.peek(32)):
            self.skip(32)
            zeros += 32
        more = 32 - ahead.bit_length()
        self.skip(more + 1)
        return zeros + more

    def align(self) -> None:
        """Moves to the start of the next byte."""
        self.skip(self._count % 8)
