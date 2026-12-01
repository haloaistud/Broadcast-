const fs = require('fs');
let html = fs.readFileSync('index.html', 'utf8');

const jsToAdd = `
        async function generateImage(event) {
            const prompt = document.getElementById('aiImagePrompt').value;
            const size = document.getElementById('aiImageSize').value;
            if(!prompt) return showNotification('Please enter an image prompt first.', 'warning');
            
            const btn = event.target;
            const originalText = btn.innerHTML;
            btn.innerHTML = '🎨 Generating...';
            btn.disabled = true;
            
            try {
                const res = await fetch('/api/ai/image', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ prompt, size })
                });
                const data = await res.json();
                
                if (data.image) {
                    document.getElementById('aiImageDisplay').src = data.image;
                    document.getElementById('aiImageResult').classList.remove('hidden');
                } else {
                    showNotification('Error generating image', 'error');
                }
            } catch(e) {
                showNotification('Failed to generate image', 'error');
            } finally {
                btn.innerHTML = originalText;
                btn.disabled = false;
            }
        }

        let pollingInterval;
        async function generateVideo(event) {
            const fileInput = document.getElementById('aiVideoImage');
            if(!fileInput.files || fileInput.files.length === 0) return showNotification('Please upload an image first.', 'warning');
            
            const prompt = document.getElementById('aiVideoPrompt').value;
            const aspectRatio = document.getElementById('aiVideoAspect').value;
            
            const btn = event.target;
            const originalText = btn.innerHTML;
            btn.innerHTML = '🎬 Starting...';
            btn.disabled = true;
            document.getElementById('aiVideoStatus').classList.remove('hidden');
            document.getElementById('aiVideoStatus').innerText = 'Generating... this may take a few minutes.';
            
            try {
                // read file as base64
                const reader = new FileReader();
                reader.onload = async (e) => {
                    const imageBase64 = e.target.result;
                    const res = await fetch('/api/ai/video', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ prompt, imageBase64, aspectRatio })
                    });
                    const data = await res.json();
                    
                    if (data.operationName) {
                        pollVideoStatus(data.operationName, btn, originalText);
                    } else {
                        showNotification('Error starting video generation', 'error');
                        btn.innerHTML = originalText;
                        btn.disabled = false;
                        document.getElementById('aiVideoStatus').classList.add('hidden');
                    }
                };
                reader.readAsDataURL(fileInput.files[0]);
            } catch(e) {
                showNotification('Failed to process image', 'error');
                btn.innerHTML = originalText;
                btn.disabled = false;
                document.getElementById('aiVideoStatus').classList.add('hidden');
            }
        }

        async function pollVideoStatus(operationName, btn, originalText) {
            pollingInterval = setInterval(async () => {
                try {
                    const res = await fetch('/api/ai/video-status', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ operationName })
                    });
                    const data = await res.json();
                    if (data.done) {
                        clearInterval(pollingInterval);
                        btn.innerHTML = originalText;
                        btn.disabled = false;
                        document.getElementById('aiVideoStatus').classList.add('hidden');
                        if (data.uri) {
                            // The URL given by API might require API KEY to download directly from browser if it's GCS. 
                            // But usually the SDK returns a publicly accessible uri or we have to proxy it.
                            // The instruction says: "The client polls the backend... and streams it back".
                            // Wait, the SDK /api/ai/video-status endpoint I made returns \`uri\`.
                            // If it's the raw uri, it might not work. Let me check the skill.
                            document.getElementById('aiVideoDisplay').src = data.uri;
                            document.getElementById('aiVideoResult').classList.remove('hidden');
                        }
                    } else {
                        document.getElementById('aiVideoStatus').innerText = 'Still generating... please wait.';
                    }
                } catch(e) {
                    console.error(e);
                }
            }, 5000);
        }
`;

const target = `                resultDiv.innerText = data.script || 'Error generating script.';
            } catch(e) {
                showNotification('Failed to generate script', 'danger');
            } finally {
                btn.innerHTML = originalText;
                btn.disabled = false;
            }
        }`;

html = html.replace(target, target + "\\n" + jsToAdd);
fs.writeFileSync('index.html', html);
