const fs = require('fs');
let html = fs.readFileSync('index.html', 'utf8');

const oldSwitch = `        function switchToRole(newRole) {
            currentRole = newRole;
            roleButtons.forEach(btn => btn.classList.remove('active', 'btn-primary', 'btn-danger', 'btn-warning'));
            Object.values(contentSections).forEach(section => section.classList.remove('active'));
            
            const activeBtn = document.querySelector(\`.role-btn[data-role="\${newRole}"]\`);
            if (activeBtn) {
                 activeBtn.classList.add('active');
                 if(newRole === 'viewer') activeBtn.classList.add('btn-primary');
                 if(newRole === 'broadcaster') activeBtn.classList.add('btn-danger');
                 if(newRole === 'admin') activeBtn.classList.add('btn-warning');
            }
            if (contentSections[newRole]) contentSections[newRole].classList.add('active');
            
            if(newRole === 'viewer') socket.emit('check-stream-status');
            if(newRole === 'admin') fetchAdminStats();
        }`;

const newSwitch = `        function switchToRole(newRole) {
            currentRole = newRole;
            roleButtons.forEach(btn => {
                btn.classList.remove('active', 'text-white');
                btn.classList.add('text-gray-400');
            });
            Object.values(contentSections).forEach(section => {
                section.style.opacity = '0';
                section.style.transform = 'translateY(10px)';
                setTimeout(() => {
                    section.classList.remove('active');
                }, 300);
            });
            
            const activeBtn = document.querySelector(\`.role-btn[data-role="\${newRole}"]\`);
            if (activeBtn) {
                 activeBtn.classList.add('active', 'text-white');
                 activeBtn.classList.remove('text-gray-400');
                 
                 // Update slider position and color
                 const slider = document.getElementById('role-slider');
                 slider.style.width = \`\${activeBtn.offsetWidth}px\`;
                 slider.style.left = \`\${activeBtn.offsetLeft}px\`;
                 
                 // Change gradient based on role
                 if (newRole === 'viewer') slider.className = 'absolute top-1.5 h-[calc(100%-12px)] bg-gradient-to-r from-blue-500 to-cyan-400 rounded-xl transition-all duration-300 ease-out z-0';
                 if (newRole === 'broadcaster') slider.className = 'absolute top-1.5 h-[calc(100%-12px)] bg-gradient-to-r from-red-500 to-orange-500 rounded-xl transition-all duration-300 ease-out z-0';
                 if (newRole === 'admin') slider.className = 'absolute top-1.5 h-[calc(100%-12px)] bg-gradient-to-r from-yellow-400 to-amber-500 rounded-xl transition-all duration-300 ease-out z-0';
            }
            
            setTimeout(() => {
                if (contentSections[newRole]) {
                    contentSections[newRole].classList.add('active');
                    // Trigger reflow
                    void contentSections[newRole].offsetWidth;
                    contentSections[newRole].style.opacity = '1';
                    contentSections[newRole].style.transform = 'translateY(0)';
                }
            }, 300);
            
            if(newRole === 'viewer') socket.emit('check-stream-status');
            if(newRole === 'admin') fetchAdminStats();
        }`;

html = html.replace(oldSwitch, newSwitch);
fs.writeFileSync('index.html', html);
