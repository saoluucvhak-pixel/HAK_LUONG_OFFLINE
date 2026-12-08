// Chạy script kiểm thử bằng Node của EXE công khai (ELECTRON_RUN_AS_NODE). Gỡ biến này khỏi môi trường để Playwright mở ĐƯỢC ứng dụng thật.
const path = require("node:path");
const [script, ...rest] = process.argv.slice(2);
delete process.env.ELECTRON_RUN_AS_NODE;
process.argv = [process.argv[0], path.resolve(script), ...rest];
require(path.resolve(script));
