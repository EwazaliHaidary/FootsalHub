"""Development settings for local FutsalHub work."""

from .base import *  # noqa: F403


DEBUG = env_bool("DJANGO_DEBUG", True)  # noqa: F405
ALLOWED_HOSTS = env_list(  # noqa: F405
    "DJANGO_ALLOWED_HOSTS", "localhost,127.0.0.1,0.0.0.0"
)
