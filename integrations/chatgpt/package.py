"""Gera o ZIP do plugin Trudx para a OpenAI Platform."""

import argparse
import json
from pathlib import Path
from urllib.parse import urlsplit
from uuid import UUID
from zipfile import ZIP_DEFLATED, ZipFile

ROOT = Path(__file__).resolve().parents[2]
ICON = "./assets/icon.png"


def https_url(value):
    url = urlsplit(value)
    if url.scheme != "https" or not url.hostname or url.username or url.password or url.fragment:
        raise argparse.ArgumentTypeError("Informe uma URL HTTPS pública sem credenciais.")
    return value


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--mcp-url", required=True, type=https_url)
    parser.add_argument("--supabase-url", required=True, type=https_url)
    parser.add_argument("--client-id", required=True, type=UUID)
    parser.add_argument("--developer", required=True)
    parser.add_argument("--support-url", type=https_url)
    parser.add_argument("--privacy-url", type=https_url)
    parser.add_argument("--terms-url", type=https_url)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()

    oauth_base = args.supabase_url.rstrip("/") + "/auth/v1/oauth"
    interface = {
        "displayName": "Trudx Tarefas",
        "shortDescription": "Organize suas tarefas do Trudx pelo ChatGPT.",
        "longDescription": (
            "Consulte e organize as tarefas da conta do Trudx que você conectar. "
            "Você pode listar tarefas, consultar seus detalhes, criar, editar e excluir tarefas."
        ),
        "developerName": args.developer,
        "category": "Productivity",
        "capabilities": ["Consultar tarefas", "Criar e editar tarefas", "Excluir com confirmação"],
        "websiteURL": "https://trudx.github.io",
        "defaultPrompt": ["Liste minhas tarefas pendentes no Trudx."],
        "composerIcon": ICON,
        "logo": ICON,
    }
    for field, value in [
        ("supportURL", args.support_url),
        ("privacyPolicyURL", args.privacy_url),
        ("termsOfServiceURL", args.terms_url),
    ]:
        if value:
            interface[field] = value

    manifest = {
        "$schema": "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json",
        "name": "trudx-tarefas",
        "version": "0.1.0",
        "description": interface["shortDescription"],
        "extensions": {
            "com.openai": {
                "interface": interface,
                "publication": {"release_notes": "Conexão OAuth com as tarefas do Trudx."},
            }
        },
    }
    mcp = {
        "$schema": "https://agent-plugins.org/schemas/1.0.0/mcp.schema.json",
        "mcpServers": {
            "trudx-tarefas": {
                "type": "streamable-http",
                "url": args.mcp_url,
                "extensions": {
                    "com.openai": {
                        "auth": {
                            "type": "oauth",
                            "authorizationUrl": oauth_base + "/authorize",
                            "tokenUrl": oauth_base + "/token",
                            "client": {
                                "mode": "provided",
                                "clientId": str(args.client_id),
                                "tokenEndpointAuthMethod": "client_secret_basic",
                            },
                            "baseScopes": ["openid"],
                        }
                    }
                },
            }
        },
    }

    with ZipFile(args.output, "x", ZIP_DEFLATED) as archive:
        archive.writestr("plugin.json", json.dumps(manifest, ensure_ascii=False, indent=2))
        archive.writestr("mcp.json", json.dumps(mcp, ensure_ascii=False, indent=2))
        archive.write(ROOT / "public/icons/icon-512.png", "assets/icon.png")


if __name__ == "__main__":
    main()
