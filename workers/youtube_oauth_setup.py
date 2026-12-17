"""One-time local OAuth bootstrap; prints a refresh token for secret-manager setup.

Run on a trusted workstation, never in a public web request or CI log:
  YOUTUBE_CLIENT_ID=... YOUTUBE_CLIENT_SECRET=... python workers/youtube_oauth_setup.py

Copy the refresh token directly into the worker's secret environment variable.
Do not commit the output or store it in Supabase.
"""
import os

from google_auth_oauthlib.flow import InstalledAppFlow

SCOPES = [
    "https://www.googleapis.com/auth/youtube.upload",
    "https://www.googleapis.com/auth/youtube.readonly",
]


def main() -> None:
    client_id = os.environ["YOUTUBE_CLIENT_ID"]
    client_secret = os.environ["YOUTUBE_CLIENT_SECRET"]
    config = {
        "installed": {
            "client_id": client_id,
            "client_secret": client_secret,
            "auth_uri": "https://accounts.google.com/o/oauth2/auth",
            "token_uri": "https://oauth2.googleapis.com/token",
            "redirect_uris": ["http://localhost"],
        }
    }
    flow = InstalledAppFlow.from_client_config(config, scopes=SCOPES)
    credentials = flow.run_local_server(
        host="localhost",
        port=0,
        access_type="offline",
        prompt="consent",
        include_granted_scopes="true",
    )
    if not credentials.refresh_token:
        raise RuntimeError(
            "Google did not return a refresh token. Revoke the previous app grant "
            "and repeat OAuth consent with prompt=consent."
        )
    print("\nOAuth authorization succeeded. Store this value as YOUTUBE_REFRESH_TOKEN:")
    print(credentials.refresh_token)
    print("\nNever commit this token or paste it into chat, tickets, or source control.")


if __name__ == "__main__":
    main()
