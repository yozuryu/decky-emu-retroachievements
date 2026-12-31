import decky


class Plugin:
    async def log_warning(self, message: str) -> None:
        decky.logger.warning(message)
