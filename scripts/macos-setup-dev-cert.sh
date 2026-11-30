#!/usr/bin/env bash
set -euo pipefail

IDENTITY="${SHOTLET_SIGN_IDENTITY:-Shotlet Dev}"
KEYCHAIN="$HOME/Library/Keychains/login.keychain-db"

if security find-identity -v -p codesigning | grep -Fq "\"$IDENTITY\""; then
  echo "Code signing identity \"$IDENTITY\" already exists."
  exit 0
fi

TMPDIR="$(mktemp -d)"
trap 'rm -rf "$TMPDIR"' EXIT

cat > "$TMPDIR/cert.cnf" <<EOF
[req]
distinguished_name = dn
x509_extensions = v3_codesign
prompt = no

[dn]
CN = $IDENTITY

[v3_codesign]
basicConstraints = critical,CA:FALSE
keyUsage = critical,digitalSignature
extendedKeyUsage = critical,codeSigning
EOF

/usr/bin/openssl req -x509 -newkey rsa:2048 -nodes -sha256 -days 3650 \
  -config "$TMPDIR/cert.cnf" \
  -keyout "$TMPDIR/key.pem" \
  -out "$TMPDIR/cert.pem"

/usr/bin/openssl x509 -in "$TMPDIR/cert.pem" -outform der -out "$TMPDIR/cert.cer"

PASS="$(/usr/bin/openssl rand -hex 16)"
/usr/bin/openssl pkcs12 -export \
  -inkey "$TMPDIR/key.pem" \
  -in "$TMPDIR/cert.pem" \
  -out "$TMPDIR/cert.p12" \
  -passout "pass:$PASS"

security import "$TMPDIR/cert.p12" \
  -k "$KEYCHAIN" \
  -P "$PASS" \
  -T /usr/bin/codesign \
  -T /usr/bin/security

security add-trusted-cert -r trustRoot -p codeSign -k "$KEYCHAIN" "$TMPDIR/cert.cer"

if ! security find-identity -v -p codesigning | grep -Fq "\"$IDENTITY\""; then
  echo "Error: failed to verify code signing identity \"$IDENTITY\" in keychain." >&2
  exit 1
fi

echo "Created and trusted code signing identity \"$IDENTITY\"."
