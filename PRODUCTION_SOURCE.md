# Production source snapshot ? 8 December 2026

Backend application source was exported from the running xspace-prod-backend container, image sha256:5c1e4688c6b71a810c458f826ac6b6f569995698ecf460a575ee7989237f89c8.

Frontend source was exported from /home/azureuser/xspace-prod-release-20261124. The public index matched xspace-prod-coupon-timeout-output-20261207, and 184 application source-map entries matched the exported source with zero differences. No UI rollback or branch merge was performed.

Mobile is the source present in that production release folder, version 1.0.2+8. Its correspondence to the current Play Store binary has NOT been verified. Do not treat this as proof of the currently published Android release source.

DEPLOYED_SOURCE_MANIFEST.json records SHA256 hashes of exported source files. Docker build configuration is retained from the server release directory. Environment files, signing keys, uploaded user data and database backups are excluded. This branch publishes source only; it does not deploy or alter production data.
