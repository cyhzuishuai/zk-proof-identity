import { expect } from "chai";
import fs from "fs";
import path from "path";
import * as snarkjs from "snarkjs";
import { PATHS, ROOT } from "../scripts/constants";
import {
  buildCircuitInput,
  verifyGroth16ProofLocally,
} from "../scripts/utils/proof";
import { requireZkArtifacts } from "./helpers/zk";

describe("证明性能（链下）", function () {
  this.timeout(120_000);

  before(function () {
    requireZkArtifacts();
  });

  it("统计 witness / proof / 验证耗时与 proof 大小", async function () {
    const secret = 10001n;
    const salt = 20002n;
    const nonce = 33333n;
    const input = await buildCircuitInput(secret, salt, nonce);

    const wtnsPath = path.join(PATHS.buildDir, "bench.wtns");

    const t0 = Date.now();
    await snarkjs.wtns.calculate(input, PATHS.wasm, wtnsPath);
    const witnessMs = Date.now() - t0;

    const t1 = Date.now();
    const { proof, publicSignals } = await snarkjs.groth16.prove(
      PATHS.zkeyFinal,
      wtnsPath
    );
    const proveMs = Date.now() - t1;

    const t2 = Date.now();
    const ok = await verifyGroth16ProofLocally(proof, publicSignals);
    const verifyMs = Date.now() - t2;

    expect(ok).to.equal(true);

    const proofJson = JSON.stringify(proof);
    const proofBytes = Buffer.byteLength(proofJson, "utf8");

    const metrics = {
      witnessMs,
      proveMs,
      verifyMs,
      proofBytes,
      publicSignalCount: publicSignals.length,
    };

    console.log("\n--- 性能指标（链下）---");
    console.log(`  witness 生成: ${witnessMs} ms`);
    console.log(`  proof 生成:   ${proveMs} ms`);
    console.log(`  本地验证:     ${verifyMs} ms`);
    console.log(`  proof 大小:   ${proofBytes} bytes (JSON)`);

    const docsDir = path.join(ROOT, "docs");
    fs.mkdirSync(docsDir, { recursive: true });
    const outPath = path.join(docsDir, "benchmark-latest.json");
    fs.writeFileSync(
      outPath,
      JSON.stringify(
        { measuredAt: new Date().toISOString(), ...metrics },
        null,
        2
      )
    );
    console.log(`  已写入: ${outPath}`);
  });
});
