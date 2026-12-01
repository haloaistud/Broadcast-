const fs = require('fs');
const cheerio = require('cheerio');
const { execSync } = require('child_process');

let html = fs.readFileSync('index.html', 'utf8');
const $ = cheerio.load(html);

let allGood = true;
$('script:not([src])').each((i, el) => {
    const scriptContent = $(el).html();
    const type = $(el).attr('type');
    
    if (type !== 'importmap' && type !== 'module') {
        const tempFile = `temp_script_${i}.js`;
        fs.writeFileSync(tempFile, scriptContent);
        try {
            execSync(`node -c ${tempFile}`, { stdio: 'inherit' });
            console.log(`Script ${i} syntax is OK`);
        } catch (e) {
            console.error(`Script ${i} syntax ERROR`);
            allGood = false;
        }
        fs.unlinkSync(tempFile);
    }
});
if (!allGood) process.exit(1);
