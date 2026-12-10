"""Update only the production feedback image and its source commit."""

import argparse
from pathlib import Path
import re


IMAGE = "492052863599.dkr.ecr.us-east-1.amazonaws.com/violoop/customer-feedback-system"
MANIFEST = "argocd/manifests/customer-feedback-system-prod/kustomization.yaml"


def update_image(text, digest, source_sha):
    if not re.fullmatch(r"sha256:[0-9a-f]{64}", digest):
        raise ValueError("Expected an immutable sha256 image digest")
    if not re.fullmatch(r"[0-9a-f]{40}", source_sha):
        raise ValueError("Expected a full application commit SHA")

    lines = text.splitlines(keepends=True)
    starts = [i for i, line in enumerate(lines) if line.rstrip() == f"  - name: {IMAGE}"]
    if len(starts) != 1 or "images:\n" not in lines:
        raise ValueError("Expected exactly one production feedback image entry")
    start = starts[0] + 1
    end = next((i for i in range(start, len(lines))
                if re.match(r"^(?:  - |\S)", lines[i])), len(lines))
    block = lines[start:end]
    digests = [i for i, line in enumerate(block) if line.startswith("    digest:")]
    comments = [i for i, line in enumerate(block) if line.startswith("    # Application commit ")]
    if len(digests) != 1 or len(comments) != 1 or any(
            re.match(r"    (newTag|newName):", line) for line in block):
        raise ValueError("Unexpected production image layout; refusing to edit")
    block[digests[0]] = f"    digest: {digest}\n"
    block[comments[0]] = f"    # Application commit {source_sha}\n"
    return "".join(lines[:start] + block + lines[end:])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("checkout", type=Path)
    parser.add_argument("digest")
    parser.add_argument("source_sha")
    args = parser.parse_args()
    path = args.checkout / MANIFEST
    before = path.read_text()
    after = update_image(before, args.digest, args.source_sha)
    if after != before:
        path.write_text(after)
        print(f"Updated {MANIFEST} to {args.digest}")
    else:
        print("Production feedback image is already current")


if __name__ == "__main__":
    main()
