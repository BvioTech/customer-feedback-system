import unittest

from update_infra_image import IMAGE, update_image


OLD_DIGEST = "sha256:" + "a" * 64
DIGEST = "sha256:" + "b" * 64
SHA = "c" * 40
ORIGINAL = (
    "apiVersion: kustomize.config.k8s.io/v1beta1\n"
    "kind: Kustomization\n"
    "configMapGenerator:\n"
    "  - name: config\n"
    "    literals:\n"
    "      - FEISHU_APP_ID=keep-me\n"
    "images:\n"
    f"  - name: {IMAGE}\n"
    f"    # Application commit {'a' * 40}\n"
    f"    digest: {OLD_DIGEST}\n"
    "  - name: another-image\n"
    f"    digest: {OLD_DIGEST}\n"
)


class UpdateImageTest(unittest.TestCase):
    def test_changes_only_target_digest_and_source_commit(self):
        expected = ORIGINAL.replace("# Application commit " + "a" * 40,
                                    "# Application commit " + SHA)
        expected = expected.replace(OLD_DIGEST, DIGEST, 1)
        self.assertEqual(update_image(ORIGINAL, DIGEST, SHA), expected)

    def test_is_idempotent(self):
        updated = update_image(ORIGINAL, DIGEST, SHA)
        self.assertEqual(update_image(updated, DIGEST, SHA), updated)

    def test_rejects_invalid_digest_or_commit(self):
        for digest, sha in [("latest", SHA), (DIGEST, "main")]:
            with self.subTest(digest=digest, sha=sha), self.assertRaises(ValueError):
                update_image(ORIGINAL, digest, sha)

    def test_rejects_missing_or_ambiguous_image(self):
        for text in [ORIGINAL.replace(IMAGE, "other"), ORIGINAL + f"  - name: {IMAGE}\n"]:
            with self.subTest(text=text), self.assertRaises(ValueError):
                update_image(text, DIGEST, SHA)

    def test_rejects_tag_and_digest_mixed_configuration(self):
        with self.assertRaises(ValueError):
            update_image(ORIGINAL.replace(f"    digest: {OLD_DIGEST}",
                                         f"    newTag: latest\n    digest: {OLD_DIGEST}", 1), DIGEST, SHA)


if __name__ == "__main__":
    unittest.main()
