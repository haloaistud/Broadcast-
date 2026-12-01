const fs = require('fs');
let html = fs.readFileSync('index.html', 'utf8');

html = html.replace('<video id="remoteVideo" autoplay playsinline style="width:100%; height:100%;"></video>', '<video id="remoteVideo" autoplay playsinline style="width:100%; height:100%; object-fit: cover;" poster="/src/assets/images/superstar_app_icon_1784839923418.jpg"></video>');
html = html.replace('<video id="localVideo" autoplay playsinline muted style="width:100%; height:100%;"></video>', '<video id="localVideo" autoplay playsinline muted style="width:100%; height:100%; object-fit: cover;" poster="/src/assets/images/superstar_app_icon_1784839923418.jpg"></video>');

fs.writeFileSync('index.html', html);
