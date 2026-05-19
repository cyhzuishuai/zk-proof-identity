import { execSync } from "child_process";
import fs from "fs";
import https from "https";
import path from "path";
import { PATHS, ROOT } from "./constants";

const SHELL = process.env.ComSpec ?? "/bin/sh";

function run(cmd: string) {
  console.log(">", cmd);
  execSync(cmd, { stdio: "inherit", cwd: ROOT, shell: SHELL });
}

function isValidPtau(filePath: string): boolean {
  if (!fs.existsSync(filePath)) return false;
  const stat = fs.statSync(filePath);
  // pot12 约 4.5MB；过小多为 XML 错误页
  if (stat.size < 1_000_000) return false;
  const buf = Buffer.alloc(8);
  const fd = fs.openSync(filePath, "r");
  fs.readSync(fd, buf, 0, 8, 0);
  fs.closeSync(fd);
  return !buf.toString("utf8").startsWith("<?xml");
}

async function downloadPtau(): Promise<void> {
  if (isValidPtau(PATHS.ptau)) return;

  if (fs.existsSync(PATHS.ptau)) {
    console.log("删除无效的 ptau 缓存...");
    fs.unlinkSync(PATHS.ptau);
  }

  console.log("下载 Powers of Tau (pot12_final.ptau)...");
  console.log("  URL:", PATHS.ptauUrl);
  fs.mkdirSync(path.dirname(PATHS.ptau), { recursive: true });

  const fetchToFile = (url: string): Promise<void> =>
    new Promise((resolve, reject) => {
      const file = fs.createWriteStream(PATHS.ptau);
      const onResponse = (res: import("http").IncomingMessage) => {
        if (
          res.statusCode &&
          res.statusCode >= 300 &&
          res.statusCode < 400 &&
          res.headers.location
        ) {
          file.close();
          fs.unlinkSync(PATHS.ptau);
          const next = new URL(res.headers.location, url).toString();
          fetchToFile(next).then(resolve).catch(reject);
          return;
        }
        if (res.statusCode !== 200) {
          file.close();
          reject(new Error(`ptau 下载失败: HTTP ${res.statusCode}`));
          return;
        }
        res.pipe(file);
        file.on("finish", () => {
          file.close();
          resolve();
        });
      };
      https.get(url, onResponse).on("error", reject);
    });

  await fetchToFile(PATHS.ptauUrl);

  if (!isValidPtau(PATHS.ptau)) {
    throw new Error("ptau 文件无效，请检查网络或手动下载后放到 build/pot12_final.ptau");
  }
  console.log("ptau 已保存:", PATHS.ptau, `(${(fs.statSync(PATHS.ptau).size / 1024 / 1024).toFixed(2)} MB)`);
}

async function main() {
  if (!fs.existsSync(PATHS.r1cs)) {
    throw new Error("请先运行: npm run circuit:compile");
  }

  fs.mkdirSync(PATHS.zkeyDir, { recursive: true });
  await downloadPtau();

  run(
    `npx snarkjs groth16 setup "${PATHS.r1cs}" "${PATHS.ptau}" "${PATHS.zkey0}"`
  );

  const entropy = `zk-identity-${Date.now()}-${Math.random()}`;
  run(
    `npx snarkjs zkey contribute "${PATHS.zkey0}" "${PATHS.zkeyFinal}" --name="dev" -v -e="${entropy}"`
  );

  run(
    `npx snarkjs zkey export verificationkey "${PATHS.zkeyFinal}" "${PATHS.vkey}"`
  );

  console.log("\nGroth16 setup 完成:");
  console.log("  zkey:", PATHS.zkeyFinal);
  console.log("  vkey:", PATHS.vkey);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
