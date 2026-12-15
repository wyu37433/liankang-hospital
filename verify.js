import { readFileSync } from "node:fs";
import { certified, hash } from "./ledger.js";
const [proofPath, keysPath] = process.argv.slice(2);
if (!proofPath || !keysPath) {
  console.error("用法 node verify.js 凭证文件.json 可信节点公钥.json");
  process.exit(2);
}
try {
  const { block, salt, payload } = JSON.parse(readFileSync(proofPath, "utf8"));
  const keys = JSON.parse(readFileSync(keysPath, "utf8"));
  if (
    !certified(block, keys) ||
    hash(salt + JSON.stringify(payload)) !== block.digest
  )
    throw Error();
  console.log(
    "验证通过，区块 #" + block.height + " 的内容摘要及联盟签名一致。",
  );
} catch {
  console.error("验证失败，请检查凭证内容、签名及可信公钥。");
  process.exitCode = 1;
}
