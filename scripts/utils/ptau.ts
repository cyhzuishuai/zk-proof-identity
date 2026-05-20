import fs from "fs";
import https from "https";
import path from "path";
import { PATHS } from "../constants";

function isValidPtau(filePath: string): boolean {
  if (!fs.existsSync(filePath)) return false;
  if (fs.statSync(filePath).size < 1_000_000) return false;
  const buf = Buffer.alloc(8);
  const fd = fs.openSync(filePath, "r");
  fs.readSync(fd, buf, 0, 8, 0);
  fs.closeSync(fd);
  return !buf.toString("utf8").startsWith("<?xml");
}

export async function downloadPtau(): Promise<void> {
  if (isValidPtau(PATHS.ptau)) return;

  if (fs.existsSync(PATHS.ptau)) fs.unlinkSync(PATHS.ptau);

  console.log("下载 Powers of Tau (pot12_final.ptau)...");
  fs.mkdirSync(path.dirname(PATHS.ptau), { recursive: true });

  await new Promise<void>((resolve, reject) => {
    const file = fs.createWriteStream(PATHS.ptau);
    const fetch = (url: string) => {
      https.get(url, (res) => {
        if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          file.close();
          if (fs.existsSync(PATHS.ptau)) fs.unlinkSync(PATHS.ptau);
          fetch(new URL(res.headers.location, url).toString());
          return;
        }
        if (res.statusCode !== 200) {
          reject(new Error(`ptau 下载失败: HTTP ${res.statusCode}`));
          return;
        }
        res.pipe(file);
        file.on("finish", () => {
          file.close();
          resolve();
        });
      }).on("error", reject);
    };
    fetch(PATHS.ptauUrl);
  });

  if (!isValidPtau(PATHS.ptau)) {
    throw new Error("ptau 文件无效");
  }
  console.log("ptau 已就绪:", PATHS.ptau);
}
