import {
  createHash,
  createPublicKey,
  generateKeyPairSync,
  sign,
  verify
} from "node:crypto";

export class AgentIdentity {
  constructor({ publicKey, privateKey }) {
    this.publicKey = publicKey;
    this.privateKey = privateKey;
    this.publicKeyDer = publicKey.export({ type: "spki", format: "der" });
    this.publicKeyEncoded = this.publicKeyDer.toString("base64");
    this.id = createHash("sha256")
      .update(this.publicKeyDer)
      .digest("hex")
      .slice(0, 32);
  }

  static generate() {
    const { publicKey, privateKey } = generateKeyPairSync("ed25519");
    return new AgentIdentity({ publicKey, privateKey });
  }

  sign(data) {
    return sign(null, Buffer.from(data, "utf8"), this.privateKey).toString("base64");
  }

  static verify(data, signature, publicKeyEncoded) {
    try {
      const publicKey = createPublicKey({
        key: Buffer.from(publicKeyEncoded, "base64"),
        type: "spki",
        format: "der"
      });
      return verify(
        null,
        Buffer.from(data, "utf8"),
        publicKey,
        Buffer.from(signature, "base64")
      );
    } catch {
      return false;
    }
  }
}
