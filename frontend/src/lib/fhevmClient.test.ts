import { describe, expect, it, vi } from "vitest";
import { ethers } from "ethers";
import {
  executeUserDecryptClue,
  parseDecryptedBoolValue,
  parseDecryptedDockIndex,
  roundViewToReceipt,
  type OnChainRoundView,
  type RelayerSdkInstance,
} from "./fhevmClient";

describe("fhevmClient Relayer SDK & Resume Logic", () => {
  it("passes numeric startTimestamp and durationDays plus checksummed address to createEIP712 and userDecrypt", async () => {
    const rawLowerAddr = "0x5fbdb2315678afecb367f032d93f642f64180aa3";
    const checksumAddr = ethers.getAddress(rawLowerAddr);
    const clueHandle = "0x" + "ab".repeat(32);

    const createEIP712 = vi.fn().mockReturnValue({
      domain: { name: "Decryption", version: "1", chainId: 11155111 },
      types: {
        EIP712Domain: [{ name: "name", type: "string" }],
        UserDecryptRequestVerification: [{ name: "publicKey", type: "bytes" }],
      },
      message: { publicKey: "0x1234" },
    });

    const userDecrypt = vi.fn().mockResolvedValue({
      [clueHandle]: true,
    });

    const mockInstance: RelayerSdkInstance = {
      generateKeypair: () => ({ publicKey: "0xpub", privateKey: "0xpriv" }),
      createEIP712,
      userDecrypt,
      publicDecrypt: vi.fn(),
    };

    const mockSigner = {
      getAddress: vi.fn().mockResolvedValue("0xf39fd6e51aad88f6f4ce6ab8827279cfffb92266"),
      signTypedData: vi.fn().mockResolvedValue("0xdeadbeef"),
    };

    const res = await executeUserDecryptClue(mockInstance, rawLowerAddr, clueHandle, mockSigner);
    expect(res.clue).toBe(true);

    // Assert createEIP712 received strictly numeric timestamps and checksummed contract address
    expect(createEIP712).toHaveBeenCalledTimes(1);
    const [, eipContracts, eipStart, eipDuration] = createEIP712.mock.calls[0];
    expect(eipContracts).toEqual([checksumAddr]);
    expect(typeof eipStart).toBe("number");
    expect(typeof eipDuration).toBe("number");
    expect(Number.isInteger(eipStart)).toBe(true);
    expect(eipDuration).toBe(1);

    // Assert userDecrypt received strictly numeric timestamps and checksummed addresses
    expect(userDecrypt).toHaveBeenCalledTimes(1);
    const [
      handlesArg,
      ,
      ,
      sigArg,
      contractsArg,
      userAddrArg,
      decryptStart,
      decryptDuration,
    ] = userDecrypt.mock.calls[0];
    expect(handlesArg).toEqual([{ handle: clueHandle, contractAddress: checksumAddr }]);
    expect(sigArg).toBe("deadbeef");
    expect(contractsArg).toEqual([checksumAddr]);
    expect(userAddrArg).toBe("0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266");
    expect(typeof decryptStart).toBe("number");
    expect(typeof decryptDuration).toBe("number");
    expect(decryptStart).toBe(eipStart);
    expect(decryptDuration).toBe(1);
  });

  it("throws explicit errors instead of silently defaulting when Relayer returns undefined handles", () => {
    expect(() => parseDecryptedBoolValue(undefined, "0xclue")).toThrow(
      /Relayer returned no decrypted clue value/
    );
    expect(() => parseDecryptedDockIndex(undefined, "0xfog")).toThrow(
      /Relayer returned no valid fog dock index/
    );
    expect(() => parseDecryptedDockIndex(4n, "0xfog")).toThrow(/out of range/);
    expect(parseDecryptedDockIndex(2n, "0xfog")).toBe(2);
    expect(parseDecryptedBoolValue(0n, "0xclue")).toBe(false);
    expect(parseDecryptedBoolValue(1n, "0xclue")).toBe(true);
  });

  it("reconstructs Active and RouteCommitted on-chain rounds for seamless reload resume", () => {
    const baseView: OnChainRoundView = {
      id: 7n,
      player: "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266",
      playerRoundIndex: 0n,
      sonarAxis: 0n,
      status: 1n, // Active
      mailbags: [5n, 1n, 1n, 2n],
      dockA: 255n,
      dockB: 255n,
      revealedFogDock: 255n,
      score: 0n,
      hitFog: false,
      startedAt: 1700000000n,
      committedAt: 0n,
      revealedAt: 0n,
      fogHandle: "0x" + "11".repeat(32),
      clueHandle: "0x" + "22".repeat(32),
    };

    const activeRec = roundViewToReceipt(baseView);
    expect(activeRec.phase).toBe("clue_sealed");
    expect(activeRec.dockA).toBeNull();
    expect(activeRec.dockB).toBeNull();

    const committedRec = roundViewToReceipt({
      ...baseView,
      status: 2n,
      dockA: 0n,
      dockB: 3n,
      committedAt: 1700000020n,
    });
    expect(committedRec.phase).toBe("committed");
    expect(committedRec.dockA).toBe(0);
    expect(committedRec.dockB).toBe(3);

    const revealedRec = roundViewToReceipt({
      ...baseView,
      status: 3n,
      dockA: 0n,
      dockB: 3n,
      revealedFogDock: 1n,
      score: 7n,
      hitFog: false,
      committedAt: 1700000020n,
      revealedAt: 1700000040n,
    });
    expect(revealedRec.phase).toBe("revealed");
    expect(revealedRec.score).toBe(7);
    expect(revealedRec.auditVerified).toBe(true);
  });
});
