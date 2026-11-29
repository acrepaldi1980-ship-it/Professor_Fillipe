import { writeFileSync } from "node:fs";
import { adminList } from "../../lib/kids/store";
const items = await adminList();
writeFileSync("/tmp/kids-drafts.json", JSON.stringify(items));
console.log(items.length, "drafts");
