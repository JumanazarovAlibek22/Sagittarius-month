 (function(){
        const canvas = document.getElementById('gameCanvas');
        const ctx = canvas.getContext('2d');
        const cw = 1000, ch = 600;
        canvas.width = cw;
        canvas.height = ch;
        
        let gameRunning = false;
        let score = 0;
        let health = 100;
        let kills = 0;
        let combo = 0;
        let maxCombo = 0;
        let highScore = 0;
        let animationId = null;
        
        // Kamonchi
        let archer = { x: 150, y: ch - 90 };
        
        let arrows = [];
        let enemies = [];
        let explosions = [];
        
        let isCharging = false;
        let chargePower = 0;
        let arrowAngle = 0;
        let mouseX = archer.x + 50, mouseY = archer.y - 20;
        
        let spawnCounter = 0;
        
        // Dushman turlari
        const ENEMY_TYPES = {
            goblin: { color: '#44AA44', hp: 1, points: 10, speed: 1.2, radius: 16, emoji: '👺' },
            orc: { color: '#AA8844', hp: 3, points: 25, speed: 0.9, radius: 22, emoji: '👹' },
            wolf: { color: '#AA6644', hp: 1, points: 15, speed: 2.0, radius: 14, emoji: '🐺' },
            healer: { color: '#44AA88', hp: 2, points: 20, speed: 1.0, radius: 18, emoji: '💚' },
            boss: { color: '#AA44AA', hp: 10, points: 100, speed: 0.6, radius: 30, emoji: '👑' }
        };
        
        class Enemy {
            constructor(x, y, type) {
                this.x = x; this.y = y;
                this.type = type;
                this.hp = ENEMY_TYPES[type].hp;
                this.maxHp = this.hp;
                this.radius = ENEMY_TYPES[type].radius;
                this.points = ENEMY_TYPES[type].points;
                this.speed = ENEMY_TYPES[type].speed;
                this.color = ENEMY_TYPES[type].color;
                this.emoji = ENEMY_TYPES[type].emoji;
                this.attackTimer = 0;
            }
            
            draw() {
                ctx.fillStyle = this.color;
                ctx.beginPath();
                ctx.arc(this.x, this.y, this.radius, 0, Math.PI*2);
                ctx.fill();
                ctx.fillStyle = 'white';
                ctx.font = `${this.radius-4}px monospace`;
                ctx.fillText(this.emoji, this.x-10, this.y+8);
                if(this.hp < this.maxHp) {
                    ctx.fillStyle = 'red';
                    ctx.fillRect(this.x-20, this.y-22, 40, 5);
                    ctx.fillStyle = 'lime';
                    ctx.fillRect(this.x-20, this.y-22, 40 * (this.hp/this.maxHp), 5);
                }
                if(this.type === 'boss') {
                    ctx.fillStyle = '#FFD700';
                    ctx.beginPath();
                    ctx.moveTo(this.x-10, this.y-28);
                    ctx.lineTo(this.x, this.y-36);
                    ctx.lineTo(this.x+10, this.y-28);
                    ctx.fill();
                }
            }
            
            update() {
                let dx = archer.x - this.x;
                let dy = archer.y - this.y;
                let len = Math.hypot(dx, dy);
                if(len > 0.01) {
                    dx /= len;
                    dy /= len;
                    this.x += dx * this.speed;
                    this.y += dy * this.speed;
                }
                this.x = Math.min(cw-40, Math.max(40, this.x));
                this.y = Math.min(ch-60, Math.max(60, this.y));
                
                let dist = Math.hypot(this.x - archer.x, this.y - archer.y);
                if(dist < this.radius + 20) {
                    this.attackTimer++;
                    if(this.attackTimer > 35) {
                        this.attackTimer = 0;
                        let damage = this.type === 'boss' ? 15 : (this.type === 'orc' ? 10 : 7);
                        health -= damage;
                        combo = 0;
                        updateUI();
                        if(health <= 0) gameOver();
                    }
                } else {
                    this.attackTimer = Math.max(0, this.attackTimer - 2);
                }
            }
            
            heal(amount) {
                this.hp = Math.min(this.maxHp, this.hp + amount);
            }
        }
        
        class Arrow {
            constructor(x, y, angle, power) {
                this.x = x; this.y = y;
                this.vx = Math.cos(angle) * power * 1.5;
                this.vy = Math.sin(angle) * power * 1.5;
                this.radius = 5;
            }
            draw() {
                ctx.fillStyle = '#DAA520';
                ctx.beginPath();
                ctx.arc(this.x, this.y, 5, 0, Math.PI*2);
                ctx.fill();
                ctx.fillStyle = '#8B6914';
                ctx.fillRect(this.x-8, this.y-2, 10, 4);
            }
            update() {
                this.x += this.vx;
                this.y += this.vy;
                this.vy += 0.3;
                return (this.x > cw+100 || this.x < -100 || this.y > ch+100);
            }
        }
        
        class Explosion {
            constructor(x,y) { this.x=x; this.y=y; this.life=10; }
            draw() {
                ctx.fillStyle = `rgba(255,${100-this.life*8},0,${1-this.life/10})`;
                ctx.beginPath();
                ctx.arc(this.x, this.y, 10-this.life/2, 0, Math.PI*2);
                ctx.fill();
                this.life--;
            }
        }
        
        function shoot(angle, power) {
            if(!gameRunning) return;
            arrows.push(new Arrow(archer.x+20, archer.y-10, angle, power));
        }
        
        function updateGame() {
            if(!gameRunning) return;
            
            // O'qlar
            for(let i=0; i<arrows.length; i++) {
                let off = arrows[i].update();
                if(off) { arrows.splice(i,1); i--; continue; }
                for(let j=0; j<enemies.length; j++) {
                    if(Math.hypot(arrows[i].x-enemies[j].x, arrows[i].y-enemies[j].y) < enemies[j].radius+6) {
                        let dmg = 1 + Math.floor(chargePower/6);
                        enemies[j].hp -= dmg;
                        explosions.push(new Explosion(arrows[i].x, arrows[i].y));
                        if(enemies[j].hp <= 0) {
                            score += enemies[j].points;
                            kills++;
                            combo++;
                            if(combo > maxCombo) maxCombo = combo;
                            updateUI();
                            enemies.splice(j,1);
                        }
                        arrows.splice(i,1);
                        i--;
                        break;
                    }
                }
            }
            
            // Dushmanlar
            for(let i=0; i<enemies.length; i++) {
                enemies[i].update();
                if(enemies[i].type === 'healer') {
                    for(let j=0; j<enemies.length; j++) {
                        if(j!==i && enemies[j].hp < enemies[j].maxHp && Math.hypot(enemies[i].x-enemies[j].x, enemies[i].y-enemies[j].y) < 90) {
                            enemies[j].heal(0.2);
                        }
                    }
                }
            }
            
            // Portlashlar
            for(let i=0; i<explosions.length; i++) {
                explosions[i].draw();
                if(explosions[i].life <= 0) explosions.splice(i,1);
            }
            
            // Spawn
            spawnCounter++;
            let rate = Math.max(40, 70 - Math.floor(kills/10));
            if(spawnCounter > rate && enemies.length < 12) {
                spawnCounter = 0;
                let r = Math.random();
                let type = 'goblin';
                if(r < 0.1 && kills > 5) type = 'boss';
                else if(r < 0.25) type = 'orc';
                else if(r < 0.45) type = 'wolf';
                else if(r < 0.55) type = 'healer';
                let side = Math.random() < 0.5 ? 30 : cw-30;
                enemies.push(new Enemy(side, 80+Math.random()*(ch-160), type));
            }
            
            // Boss spawn
            if(kills > 0 && kills % 15 === 0 && !enemies.some(e=>e.type==='boss')) {
                enemies.push(new Enemy(cw/2, 70, 'boss'));
            }
        }
        
        function render() {
            if(!gameRunning) return;
            // Fon
            ctx.fillStyle = '#2a5a2a';
            ctx.fillRect(0,0,cw,ch);
            for(let i=0; i<10; i++) {
                ctx.fillStyle = '#3a7a3a';
                ctx.fillRect(50+i*90, ch-120, 25, 100);
                ctx.fillStyle = '#2a6a2a';
                ctx.beginPath();
                ctx.arc(62+i*90, ch-130, 25, 0, Math.PI*2);
                ctx.fill();
            }
            
            // Dushmanlar
            for(let e of enemies) e.draw();
            for(let a of arrows) a.draw();
            for(let e of explosions) e.draw();
            
            // KAMONCHI ODAM
            // Soya
            ctx.fillStyle = 'rgba(0,0,0,0.3)';
            ctx.beginPath();
            ctx.ellipse(archer.x+8, archer.y+15, 15, 6, 0, 0, Math.PI*2);
            ctx.fill();
            // Oyoq
            ctx.fillStyle = '#3A2A1A';
            ctx.fillRect(archer.x-3, archer.y+8, 8, 20);
            ctx.fillRect(archer.x+8, archer.y+8, 8, 20);
            // Tana
            ctx.fillStyle = '#2A6A2A';
            ctx.fillRect(archer.x-6, archer.y-5, 25, 28);
            // Kamar
            ctx.fillStyle = '#8B4513';
            ctx.fillRect(archer.x-6, archer.y+8, 25, 5);
            // Bosh
            ctx.fillStyle = '#D2A06A';
            ctx.beginPath();
            ctx.arc(archer.x+6, archer.y-12, 12, 0, Math.PI*2);
            ctx.fill();
            // Shapka
            ctx.fillStyle = '#2A5A2A';
            ctx.fillRect(archer.x-4, archer.y-24, 20, 12);
            ctx.fillStyle = '#FFD700';
            ctx.fillRect(archer.x+2, archer.y-26, 8, 5);
            // Ko'z
            ctx.fillStyle = 'white';
            ctx.beginPath();
            ctx.arc(archer.x, archer.y-14, 2.5, 0, Math.PI*2);
            ctx.arc(archer.x+12, archer.y-14, 2.5, 0, Math.PI*2);
            ctx.fill();
            ctx.fillStyle = 'black';
            ctx.beginPath();
            ctx.arc(archer.x+1, archer.y-14, 1.5, 0, Math.PI*2);
            ctx.arc(archer.x+13, archer.y-14, 1.5, 0, Math.PI*2);
            ctx.fill();
            // Kamon
            ctx.beginPath();
            ctx.moveTo(archer.x+18, archer.y-5);
            ctx.quadraticCurveTo(archer.x+32, archer.y-15, archer.x+18, archer.y-25);
            ctx.lineWidth = 4;
            ctx.strokeStyle = '#8B6914';
            ctx.stroke();
            
            // Kuch chizig'i
            if(isCharging && chargePower > 0) {
                let angle = Math.atan2(mouseY - (archer.y-10), mouseX - (archer.x+18));
                let ex = archer.x+18 + Math.cos(angle) * (40 + chargePower*3);
                let ey = archer.y-10 + Math.sin(angle) * (40 + chargePower*3);
                ctx.beginPath();
                ctx.moveTo(archer.x+18, archer.y-10);
                ctx.lineTo(ex, ey);
                ctx.strokeStyle = `rgba(255,${200-chargePower*5},0,0.8)`;
                ctx.lineWidth = 3;
                ctx.stroke();
            }
            
            // Kombo
            if(combo > 3) {
                ctx.fillStyle = '#ffaa44';
                ctx.font = "bold 16px monospace";
                ctx.fillText(`⚡ ${combo}x COMBO!`, archer.x-25, archer.y-40);
            }
            
            // Health bar
            ctx.fillStyle = 'red';
            ctx.fillRect(20, 45, 200, 12);
            ctx.fillStyle = 'lime';
            ctx.fillRect(20, 45, 2*health, 12);
            ctx.fillStyle = 'white';
            ctx.font = "bold 12px monospace";
            ctx.fillText(`❤️ ${Math.floor(health)}%`, 20, 43);
        }
        
        function updateUI() {
            document.getElementById('scoreValue').innerHTML = Math.floor(score);
            document.getElementById('healthValue').innerHTML = Math.max(0, Math.floor(health));
            document.getElementById('killsValue').innerHTML = kills;
            document.getElementById('comboValue').innerHTML = combo;
            if(score > highScore) {
                highScore = score;
                localStorage.setItem('archerHigh', highScore);
                document.getElementById('highScoreValue').innerHTML = highScore;
            }
        }
        
        function showNotification(msg, isError) {
            let div = document.createElement('div');
            div.className = 'notification';
            div.textContent = msg;
            document.querySelector('.game-wrapper').appendChild(div);
            setTimeout(() => div.remove(), 1500);
        }
        
        // Mice
        function onMouseDown(e) {
            if(!gameRunning) return;
            e.preventDefault();
            isCharging = true;
            chargePower = 0;
        }
        
        function onMouseMove(e) {
            if(!gameRunning) return;
            e.preventDefault();
            let rect = canvas.getBoundingClientRect();
            let scaleX = cw/rect.width, scaleY = ch/rect.height;
            let cx, cy;
            if(e.touches) { cx = e.touches[0].clientX; cy = e.touches[0].clientY; }
            else { cx = e.clientX; cy = e.clientY; }
            mouseX = (cx - rect.left) * scaleX;
            mouseY = (cy - rect.top) * scaleY;
            if(isCharging) {
                let dx = mouseX - (archer.x+18);
                let dy = mouseY - (archer.y-10);
                chargePower = Math.min(22, Math.hypot(dx,dy)/4);
                arrowAngle = Math.atan2(dy, dx);
                document.getElementById('powerFill').style.width = (chargePower/22)*100 + '%';
            }
        }
        
        function onMouseUp(e) {
            if(!gameRunning || !isCharging) return;
            e.preventDefault();
            if(chargePower > 2) shoot(arrowAngle, chargePower);
            isCharging = false;
            chargePower = 0;
            document.getElementById('powerFill').style.width = '0%';
        }
        
        function resetGame() {
            gameRunning = false;
            if(animationId) cancelAnimationFrame(animationId);
            score = 0; health = 100; kills = 0; combo = 0; maxCombo = 0;
            arrows = []; enemies = []; explosions = [];
            spawnCounter = 0; isCharging = false; chargePower = 0;
            archer.x = 150; archer.y = ch-90;
            updateUI();
            gameRunning = true;
            function loop(){
                if(!gameRunning) return;
                updateGame();
                render();
                animationId = requestAnimationFrame(loop);
            }
            animationId = requestAnimationFrame(loop);
        }
        
        function gameOver() {
            if(!gameRunning) return;
            gameRunning = false;
            if(animationId) cancelAnimationFrame(animationId);
            document.getElementById('finalScore').innerHTML = Math.floor(score);
            document.getElementById('finalKills').innerHTML = kills;
            document.getElementById('maxCombo').innerHTML = maxCombo;
            document.getElementById('gameOverScreen').style.display = 'flex';
        }
        
        function init() {
            let saved = localStorage.getItem('archerHigh');
            if(saved) highScore = parseInt(saved);
            document.getElementById('highScoreValue').innerHTML = highScore;
            document.getElementById('startBtn').onclick = () => {
                resetGame();
                document.getElementById('startScreen').style.display = 'none';
                document.getElementById('gameOverScreen').style.display = 'none';
            };
            document.getElementById('restartBtn').onclick = () => {
                resetGame();
                document.getElementById('startScreen').style.display = 'none';
                document.getElementById('gameOverScreen').style.display = 'none';
            };
            canvas.addEventListener('mousedown', onMouseDown);
            canvas.addEventListener('mousemove', onMouseMove);
            canvas.addEventListener('mouseup', onMouseUp);
            canvas.addEventListener('touchstart', onMouseDown, {passive:false});
            canvas.addEventListener('touchmove', onMouseMove, {passive:false});
            canvas.addEventListener('touchend', onMouseUp);
            gameRunning = false;
            render();
        }
        init();
    })();