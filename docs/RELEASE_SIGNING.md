# Release Signing

The release APK must always be signed with the same keystore. If the key is lost, Android will reject future updates unless the app is uninstalled, which would remove pairing and cached media.

## Local Files

These are ignored and must not be committed:

- `apps/android/amahlink-release.jks`
- `apps/android/keystore.properties`

Copy `apps/android/keystore.properties.example` to `apps/android/keystore.properties` and fill in local values. Store a keystore backup securely.

## Generate A New Keystore

Only do this before installing the first real family tablet build:

```bash
keytool -genkeypair \
  -v \
  -keystore apps/android/amahlink-release.jks \
  -alias amahlink \
  -keyalg RSA \
  -keysize 4096 \
  -validity 10000
```

Create `apps/android/keystore.properties`:

```properties
AMAHLINK_KEYSTORE_FILE=/absolute/path/to/apps/android/amahlink-release.jks
AMAHLINK_KEYSTORE_PASSWORD=...
AMAHLINK_KEY_ALIAS=amahlink
AMAHLINK_KEY_PASSWORD=...
```

Build:

```bash
cd apps/android
./gradlew assembleRelease
```

Package:

```bash
scripts/create-release.sh 1.0.0
```

The first hospital installation and every future physical update must use this same keystore. Follow [REDMI_DEPLOYMENT.md](REDMI_DEPLOYMENT.md) for device-owner provisioning and the mandatory acceptance tests.
