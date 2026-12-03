import { TokenVerificationError, TokenVerificationErrorReason } from "@clerk/backend/errors";

import { ClerkIdentityPort, isRejectedToken } from "#src/modules/auth/service/ClerkIdentityPort";

function verificationError(reason: string): TokenVerificationError {
  return new TokenVerificationError({ reason, message: "test" });
}

describe("ClerkIdentityPort token checks", () => {
  it.each([
    TokenVerificationErrorReason.TokenExpired,
    TokenVerificationErrorReason.TokenInvalid,
    TokenVerificationErrorReason.TokenInvalidSignature,
    TokenVerificationErrorReason.TokenInvalidAuthorizedParties,
    TokenVerificationErrorReason.TokenNotActiveYet,
    TokenVerificationErrorReason.JWKKidMismatch,
  ])("treats %s as a rejected token", (reason) => {
    expect(isRejectedToken(verificationError(reason))).toBe(true);
  });

  it.each([
    TokenVerificationErrorReason.RemoteJWKFailedToLoad,
    TokenVerificationErrorReason.RemoteJWKInvalid,
    TokenVerificationErrorReason.InvalidSecretKey,
    TokenVerificationErrorReason.JWKFailedToResolve,
    TokenVerificationErrorReason.LocalJWKMissing,
  ])("treats %s as the provider being unavailable", (reason) => {
    expect(isRejectedToken(verificationError(reason))).toBe(false);
  });

  it("treats errors outside Clerk's token checks (network) as the provider being unavailable", () => {
    expect(isRejectedToken(new TypeError("fetch failed"))).toBe(false);
  });

  it("answers no identity for a malformed token without asking Clerk", async () => {
    const port = new ClerkIdentityPort({
      secretKey: "sk_test_unit",
      authorizedParties: ["http://app.localhost:5300"],
    });

    await expect(port.verifyToken("not-a-jwt")).resolves.toBeNull();
  });
});
