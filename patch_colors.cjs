const fs = require('fs');
let html = fs.readFileSync('index.html', 'utf8');

const oldRoot = `:root {
            /* Primary Colors from Design System Guide */
            --primary-gradient: linear-gradient(135deg, #ff6b6b, #4ecdc4, #45b7d1, #f9ca24);
            --primary-dark: #0f0f23;
            --primary-medium: #1a1a3e;
            --primary-light: #2d1b69;

            /* Channel Colors */
            --indie-color: #e056fd;
            --live-color: #ff6b6b;
            --nerd-color: #f39c12;

            /* Status Colors */
            --success-color: #4ecdc4;
            --warning-color: #f9ca24;
            --error-color: #ff6b6b;
            --info-color: #45b7d1;`;

const newRoot = `:root {
            /* Primary Colors based on New Image */
            --primary-gradient: linear-gradient(135deg, #fbbf24, #ec4899, #a855f7);
            --btn-primary-gradient: linear-gradient(135deg, #a855f7, #ec4899);
            --primary-dark: #090514;
            --primary-medium: #150a21;
            --primary-light: #2b1443;

            /* Channel Colors */
            --indie-color: #a855f7;
            --live-color: #ec4899;
            --nerd-color: #fbbf24;

            /* Status Colors */
            --success-color: #fbbf24;
            --warning-color: #f59e0b;
            --error-color: #ec4899;
            --info-color: #a855f7;`;

html = html.replace(oldRoot, newRoot);
fs.writeFileSync('index.html', html);
