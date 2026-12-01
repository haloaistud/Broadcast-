const fs = require('fs');
let html = fs.readFileSync('index.html', 'utf8');

const jsInjection = `
        // --- AI BUILDER ---
        async function generateScript() {
            const prompt = document.getElementById('aiScriptPrompt').value;
            if(!prompt) return showNotification('Please enter a topic first.', 'warning');
            
            const btn = event.target;
            const originalText = btn.innerHTML;
            btn.innerHTML = '✨ Generating...';
            btn.disabled = true;
            
            try {
                const res = await fetch('/api/ai/script', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ prompt })
                });
                const data = await res.json();
                
                const resultDiv = document.getElementById('aiScriptResult');
                resultDiv.classList.remove('hidden');
                resultDiv.innerText = data.script || 'Error generating script.';
            } catch(e) {
                showNotification('Failed to generate script', 'danger');
            } finally {
                btn.innerHTML = originalText;
                btn.disabled = false;
            }
        }

        // --- POLL LOGIC ---`;

html = html.replace('        // --- POLL LOGIC ---', jsInjection);
fs.writeFileSync('index.html', html);
