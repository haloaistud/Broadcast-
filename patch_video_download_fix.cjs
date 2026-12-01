const fs = require('fs');
let ts = fs.readFileSync('server.ts', 'utf8');

const target = `        if (videoRes.body && videoRes.body.pipeTo) {
            // Using Web Streams API (Node 18+)
            videoRes.body.pipeTo(
                new WritableStream({
                    write(chunk) { res.write(chunk); },
                    close() { res.end(); }
                })
            );
        } else {
             // Fallback for older fetch implementations
             videoRes.body.pipe(res);
        }`;

const replacement = `        const { Readable } = require('stream');
        if (videoRes.body) {
            Readable.fromWeb(videoRes.body).pipe(res);
        } else {
            res.status(500).send('No video body');
        }`;

ts = ts.replace(target, replacement);
fs.writeFileSync('server.ts', ts);
