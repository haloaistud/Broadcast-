const fs = require('fs');
let ts = fs.readFileSync('server.ts', 'utf8');

ts = ts.replace("import { GenerateVideosOperation } from '@google/genai';", "");

const oldImport = "import { GoogleGenAI } from '@google/genai';";
const newImport = "import { GoogleGenAI, GenerateVideosOperation } from '@google/genai';";
ts = ts.replace(oldImport, newImport);

fs.writeFileSync('server.ts', ts);
