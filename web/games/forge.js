(() => {
    class CraftArmForge {
        constructor(canvas, host) {
            this.canvas = canvas;
            this.ctx = canvas.getContext('2d', { alpha: false });
            this.host = host;
            this.state = 'metal_heat';
            this.pointer = { x: innerWidth / 2, y: innerHeight / 2 };
            this.holding = false;
            this.heat = 0;
            this.barrelFill = 0;
            this.magFill = 0;
            this.cool = 0;
            this.extracted = { barrel: false, magazine: false };
            this.mixLoaded = { powder: false, military: false };
            this.mixHeat = 0;
            this.stockFill = 0;
            this.stockCool = 0;
            this.stockExtracted = false;
            this.drag = null;
            this.assembly = { barrel: false, magazine: false, stock: false };
            this.screws = [false, false, false];
            this.activeScrew = null;
            this.screwProgress = 0;
            this.lastTime = 0;
            this.audio = null;
            this.done = false;
            this.bind();
            this.describe();
        }

        resize() {
            const ratio = Math.min(devicePixelRatio || 1, 2);
            const width = Math.floor(innerWidth * ratio), height = Math.floor(innerHeight * ratio);
            if (this.canvas.width !== width || this.canvas.height !== height) {
                this.canvas.width = width; this.canvas.height = height;
                this.canvas.style.width = `${innerWidth}px`; this.canvas.style.height = `${innerHeight}px`;
            }
            this.ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
            this.w = innerWidth; this.h = innerHeight;
        }

        beep(frequency = 440, duration = .08) {
            try {
                this.audio ||= new (AudioContext || webkitAudioContext)();
                const osc = this.audio.createOscillator(), gain = this.audio.createGain();
                osc.type = 'triangle'; osc.frequency.value = frequency;
                gain.gain.setValueAtTime(.045, this.audio.currentTime);
                gain.gain.exponentialRampToValueAtTime(.001, this.audio.currentTime + duration);
                osc.connect(gain); gain.connect(this.audio.destination); osc.start(); osc.stop(this.audio.currentTime + duration);
            } catch (_) {}
        }

        describe() {
            const descriptions = {
                metal_heat: [1, 'Fonte de la ferraille', 'Maintenez la commande du four pour porter le métal à température.'],
                metal_pour: [1, 'Moulage du canon et du chargeur', 'Maintenez le creuset au-dessus de chaque empreinte pour verser le métal.'],
                metal_cool: [1, 'Refroidissement du métal', 'Patientez pendant la solidification des deux pièces.'],
                metal_extract: [1, 'Extraction des premières pièces', 'Cliquez sur le canon puis le chargeur refroidis pour les réserver.'],
                mix_load: [2, 'Préparation du composite', 'Glissez la poudre puis le matériel militaire dans le creuset.'],
                mix_heat: [2, 'Fusion du composite', 'Maintenez la commande du four pour homogénéiser le mélange.'],
                stock_pour: [2, 'Moulage de la crosse', 'Maintenez le creuset au-dessus du moule de la crosse.'],
                stock_cool: [2, 'Refroidissement de la crosse', 'Laissez la pièce refroidir complètement.'],
                stock_extract: [2, 'Extraction de la crosse', 'Cliquez sur la pièce refroidie pour la sortir du moule.'],
                assembly: [3, 'Assemblage du SNS Pistol', 'Glissez le canon, la crosse et le chargeur sur leurs silhouettes.'],
                tighten: [3, 'Serrage final', 'Cliquez sur chaque vis et laissez le tournevis terminer le serrage.'],
                done: [3, 'Contrôle final', 'Fabrication terminée. Contrôle de la pièce en cours.']
            };
            const value = descriptions[this.state];
            this.host.stage(value[0], value[1], value[2]);
            this.updateProgress();
        }

        updateProgress() {
            let value = 0, label;
            if (this.state === 'metal_heat') value = this.heat;
            else if (this.state === 'metal_pour') value = (this.barrelFill + this.magFill) / 2;
            else if (this.state === 'metal_cool') value = this.cool;
            else if (this.state === 'metal_extract') value = (Number(this.extracted.barrel) + Number(this.extracted.magazine)) * 50;
            else if (this.state === 'mix_load') value = (Number(this.mixLoaded.powder) + Number(this.mixLoaded.military)) * 50;
            else if (this.state === 'mix_heat') value = this.mixHeat;
            else if (this.state === 'stock_pour') value = this.stockFill;
            else if (this.state === 'stock_cool') value = this.stockCool;
            else if (this.state === 'stock_extract') value = this.stockExtracted ? 100 : 0;
            else if (this.state === 'assembly') value = Object.values(this.assembly).filter(Boolean).length / 3 * 100;
            else if (this.state === 'tighten') value = this.screws.filter(Boolean).length / 3 * 100;
            else value = 100;
            if (this.state.includes('cool')) label = `${Math.round(value)}%`;
            this.host.progress(value, label);
        }

        change(state) {
            this.state = state;
            this.holding = false;
            this.drag = null;
            this.describe();
            this.beep(520, .11);
        }

        rect(x, y, w, h) { return { x: this.w * x, y: this.h * y, w: this.w * w, h: this.h * h }; }
        inside(rect, x = this.pointer.x, y = this.pointer.y) { return x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h; }
        center(rect) { return { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 }; }
        furnaceButton() { return this.rect(.125, .59, .12, .1); }
        crucible() { return this.rect(.17, .35, .16, .16); }
        barrelMold() { return this.rect(.48, .31, .34, .13); }
        magazineMold() { return this.rect(.62, .5, .13, .22); }
        stockMold() { return this.rect(.5, .34, .29, .35); }
        powderBin() { return this.rect(.11, .34, .13, .13); }
        militaryBin() { return this.rect(.11, .52, .13, .13); }

        assemblyPieces() {
            return {
                barrel: { source: this.rect(.1, .7, .29, .08), target: this.rect(.35, .35, .4, .1) },
                stock: { source: this.rect(.43, .68, .16, .2), target: this.rect(.54, .43, .18, .28) },
                magazine: { source: this.rect(.7, .69, .08, .19), target: this.rect(.57, .53, .08, .18) }
            };
        }

        screwPoints() {
            return [{ x: this.w*.5, y: this.h*.46 }, { x: this.w*.65, y: this.h*.42 }, { x: this.w*.61, y: this.h*.61 }];
        }

        bind() {
            this.down = event => {
                this.pointer = { x: event.clientX, y: event.clientY };
                if (this.state === 'metal_heat' || this.state === 'mix_heat') {
                    if (this.inside(this.furnaceButton())) this.holding = true;
                } else if (this.state === 'metal_pour' || this.state === 'stock_pour') {
                    this.holding = true;
                } else if (this.state === 'metal_extract') {
                    if (!this.extracted.barrel && this.inside(this.barrelMold())) this.extracted.barrel = true;
                    else if (!this.extracted.magazine && this.inside(this.magazineMold())) this.extracted.magazine = true;
                    this.updateProgress();
                    if (this.extracted.barrel && this.extracted.magazine) setTimeout(() => this.change('mix_load'), 450);
                } else if (this.state === 'mix_load') {
                    if (!this.mixLoaded.powder && this.inside(this.powderBin())) this.drag = 'powder';
                    else if (!this.mixLoaded.military && this.inside(this.militaryBin())) this.drag = 'military';
                } else if (this.state === 'stock_extract') {
                    if (this.inside(this.stockMold())) { this.stockExtracted = true; this.updateProgress(); setTimeout(() => this.change('assembly'), 450); }
                } else if (this.state === 'assembly') {
                    const pieces = this.assemblyPieces();
                    for (const [name, piece] of Object.entries(pieces)) if (!this.assembly[name] && this.inside(piece.source)) { this.drag = name; break; }
                } else if (this.state === 'tighten' && this.activeScrew === null) {
                    const points = this.screwPoints();
                    for (let i = 0; i < points.length; i++) {
                        if (!this.screws[i] && Math.hypot(event.clientX - points[i].x, event.clientY - points[i].y) < 32) { this.activeScrew = i; this.screwProgress = 0; break; }
                    }
                }
            };
            this.move = event => { this.pointer = { x: event.clientX, y: event.clientY }; };
            this.up = event => {
                this.pointer = { x: event.clientX, y: event.clientY };
                this.holding = false;
                if (this.state === 'mix_load' && this.drag) {
                    if (this.inside(this.crucible())) this.mixLoaded[this.drag] = true;
                    this.drag = null; this.updateProgress();
                    if (this.mixLoaded.powder && this.mixLoaded.military) setTimeout(() => this.change('mix_heat'), 350);
                } else if (this.state === 'assembly' && this.drag) {
                    const name = this.drag, target = this.assemblyPieces()[name].target;
                    const targetCenter = this.center(target);
                    if (Math.hypot(event.clientX - targetCenter.x, event.clientY - targetCenter.y) < Math.max(target.w, target.h) * .55) this.assembly[name] = true;
                    this.drag = null; this.updateProgress();
                    if (Object.values(this.assembly).every(Boolean)) setTimeout(() => this.change('tighten'), 450);
                } else this.drag = null;
            };
            addEventListener('pointerdown', this.down);
            addEventListener('pointermove', this.move);
            addEventListener('pointerup', this.up);
        }

        update(time) {
            const delta = this.lastTime ? Math.min(.05, time - this.lastTime) : 0;
            this.lastTime = time;
            if (this.state === 'metal_heat' && this.holding && this.inside(this.furnaceButton())) {
                this.heat = Math.min(100, this.heat + delta * 27); this.updateProgress();
                if (this.heat >= 100) this.change('metal_pour');
            } else if (this.state === 'metal_pour' && this.holding) {
                if (this.inside(this.barrelMold())) this.barrelFill = Math.min(100, this.barrelFill + delta * 30);
                if (this.inside(this.magazineMold())) this.magFill = Math.min(100, this.magFill + delta * 30);
                this.updateProgress();
                if (this.barrelFill >= 100 && this.magFill >= 100) this.change('metal_cool');
            } else if (this.state === 'metal_cool') {
                this.cool = Math.min(100, this.cool + delta * 20); this.updateProgress();
                if (this.cool >= 100) this.change('metal_extract');
            } else if (this.state === 'mix_heat' && this.holding && this.inside(this.furnaceButton())) {
                this.mixHeat = Math.min(100, this.mixHeat + delta * 26); this.updateProgress();
                if (this.mixHeat >= 100) this.change('stock_pour');
            } else if (this.state === 'stock_pour' && this.holding && this.inside(this.stockMold())) {
                this.stockFill = Math.min(100, this.stockFill + delta * 29); this.updateProgress();
                if (this.stockFill >= 100) this.change('stock_cool');
            } else if (this.state === 'stock_cool') {
                this.stockCool = Math.min(100, this.stockCool + delta * 20); this.updateProgress();
                if (this.stockCool >= 100) this.change('stock_extract');
            } else if (this.state === 'tighten' && this.activeScrew !== null) {
                this.screwProgress = Math.min(1, this.screwProgress + delta / .9);
                if (this.screwProgress >= 1) {
                    this.screws[this.activeScrew] = true; this.activeScrew = null; this.screwProgress = 0; this.updateProgress(); this.beep(700, .08);
                    if (this.screws.every(Boolean)) { this.change('done'); this.done = true; setTimeout(() => this.host.success(), 600); }
                }
            }
        }

        rounded(x, y, w, h, r, fill, stroke, width = 1) {
            const ctx = this.ctx; ctx.beginPath(); ctx.roundRect(x, y, w, h, r);
            if (fill) { ctx.fillStyle = fill; ctx.fill(); }
            if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = width; ctx.stroke(); }
        }

        background() {
            const ctx = this.ctx;
            const gradient = ctx.createLinearGradient(0, 0, 0, this.h);
            gradient.addColorStop(0, '#182020'); gradient.addColorStop(1, '#090d0e');
            ctx.fillStyle = gradient; ctx.fillRect(0, 0, this.w, this.h);
            ctx.fillStyle = '#261c15'; ctx.fillRect(0, this.h*.19, this.w, this.h*.64);
            for (let y = this.h*.2; y < this.h*.83; y += 34) {
                ctx.fillStyle = y % 68 < 1 ? 'rgba(255,255,255,.018)' : 'rgba(0,0,0,.055)'; ctx.fillRect(0, y, this.w, 2);
            }
            const steel = ctx.createLinearGradient(0, this.h*.22, 0, this.h*.78);
            steel.addColorStop(0, 'rgba(67,72,68,.68)'); steel.addColorStop(.5, 'rgba(30,35,34,.72)'); steel.addColorStop(1, 'rgba(13,17,17,.84)');
            this.rounded(this.w*.055, this.h*.23, this.w*.89, this.h*.53, 18, steel, 'rgba(182,151,105,.25)', 2);
        }

        drawFurnace(value, mixed = false) {
            const ctx = this.ctx, body = this.rect(.08, .28, .28, .43), crucible = this.crucible(), button = this.furnaceButton();
            this.rounded(body.x, body.y, body.w, body.h, 15, '#252b29', '#69716c', 3);
            this.rounded(body.x+18, body.y+18, body.w-36, body.h*.38, 9, '#0c0e0d', '#555c58', 2);
            const glow = ctx.createRadialGradient(body.x+body.w/2,body.y+body.h*.28,4,body.x+body.w/2,body.y+body.h*.28,body.w*.3);
            glow.addColorStop(0,`rgba(255,225,115,${.35+value/160})`);glow.addColorStop(.35,`rgba(255,94,28,${.25+value/150})`);glow.addColorStop(1,'rgba(80,16,6,0)');ctx.fillStyle=glow;ctx.fillRect(body.x+15,body.y+10,body.w-30,body.h*.45);
            this.rounded(crucible.x,crucible.y,crucible.w,crucible.h,7,'#252927','#8a918c',2);
            ctx.fillStyle = value > 10 ? `rgb(255,${Math.round(75+value)},35)` : '#4e5551'; ctx.beginPath();ctx.ellipse(crucible.x+crucible.w/2,crucible.y+crucible.h*.3,crucible.w*.36,crucible.h*.17,0,0,Math.PI*2);ctx.fill();
            if(mixed){ctx.fillStyle='rgba(230,192,91,.6)';for(let i=0;i<8;i++){ctx.beginPath();ctx.arc(crucible.x+25+i*11,crucible.y+25+(i%3)*8,3,0,Math.PI*2);ctx.fill();}}
            const active=this.holding&&this.inside(button);this.rounded(button.x,button.y,button.w,button.h,9,active?'#a94728':'#613126',active?'#ffb064':'#9c6048',2);ctx.fillStyle='#f3d6b4';ctx.font='800 11px Inter';ctx.textAlign='center';ctx.fillText('MAINTENIR',button.x+button.w/2,button.y+button.h/2+4);
            ctx.fillStyle='#9da7a2';ctx.font='800 10px Inter';ctx.fillText(`${Math.round(value)} °`,body.x+body.w/2,body.y+body.h-24);
        }

        drawMold(rect, type, fill, cool) {
            const ctx=this.ctx;this.rounded(rect.x,rect.y,rect.w,rect.h,10,'#1b201f','#606965',3);this.rounded(rect.x+10,rect.y+10,rect.w-20,rect.h-20,7,'#090c0c','#343c39',2);
            const temperature = Math.max(0, 1-(cool||0)/100), colour = fill > 0 ? `rgb(${Math.round(100+155*temperature)},${Math.round(105-45*temperature)},${Math.round(95-65*temperature)})` : '#151a19';
            ctx.fillStyle=colour;
            if(type==='barrel'){this.rounded(rect.x+rect.w*.08,rect.y+rect.h*.35,rect.w*.84,rect.h*.3,rect.h*.12,colour,null);ctx.fillRect(rect.x+rect.w*.72,rect.y+rect.h*.28,rect.w*.13,rect.h*.44);}
            else if(type==='magazine'){ctx.beginPath();ctx.moveTo(rect.x+rect.w*.27,rect.y+rect.h*.1);ctx.lineTo(rect.x+rect.w*.75,rect.y+rect.h*.1);ctx.lineTo(rect.x+rect.w*.65,rect.y+rect.h*.9);ctx.lineTo(rect.x+rect.w*.2,rect.y+rect.h*.9);ctx.closePath();ctx.fill();}
            else{ctx.beginPath();ctx.moveTo(rect.x+rect.w*.2,rect.y+rect.h*.08);ctx.lineTo(rect.x+rect.w*.82,rect.y+rect.h*.08);ctx.lineTo(rect.x+rect.w*.69,rect.y+rect.h*.9);ctx.lineTo(rect.x+rect.w*.1,rect.y+rect.h*.9);ctx.closePath();ctx.fill();}
            if(fill>0){ctx.shadowColor=temperature>.3?'#ff5428':'transparent';ctx.shadowBlur=18*temperature;ctx.strokeStyle='rgba(255,211,150,.55)';ctx.lineWidth=2;ctx.stroke();ctx.shadowBlur=0;}
        }

        drawLadle() {
            if(!this.holding || !['metal_pour','stock_pour'].includes(this.state))return;const ctx=this.ctx,x=this.pointer.x,y=this.pointer.y;ctx.save();ctx.translate(x,y-55);ctx.rotate(-.28);this.rounded(-34,-15,68,36,12,'#303735','#909a94',2);ctx.fillStyle='#ff6c26';ctx.beginPath();ctx.ellipse(0,0,25,10,0,0,Math.PI*2);ctx.fill();ctx.fillStyle='#747e78';ctx.fillRect(28,-5,90,10);ctx.restore();ctx.strokeStyle='#ff7a2d';ctx.lineWidth=7;ctx.beginPath();ctx.moveTo(x,y-35);ctx.lineTo(x,y+15);ctx.stroke();ctx.fillStyle='rgba(255,159,69,.45)';for(let i=0;i<5;i++){ctx.beginPath();ctx.arc(x+(i-2)*5,y+20+i%2*7,3,0,Math.PI*2);ctx.fill();}}

        drawBins() {
            const ctx=this.ctx;
            for(const [name,rect,label,colour] of [['powder',this.powderBin(),'POUDRE','#c5ab6d'],['military',this.militaryBin(),'MILITAIRE','#68745e']]){
                const loaded=this.mixLoaded[name];this.rounded(rect.x,rect.y,rect.w,rect.h,8,loaded?'#151918':'#2b302d','#66706a',2);if(!loaded){ctx.fillStyle=colour;for(let i=0;i<18;i++){ctx.beginPath();ctx.arc(rect.x+15+(i%6)*17,rect.y+18+Math.floor(i/6)*17,4+(i%3),0,Math.PI*2);ctx.fill();}}ctx.fillStyle='#d9e0dc';ctx.font='800 9px Inter';ctx.textAlign='center';ctx.fillText(loaded?'VERSÉ':label,rect.x+rect.w/2,rect.y+rect.h-10);
            }
            if(this.drag){const colour=this.drag==='powder'?'#c5ab6d':'#68745e';ctx.fillStyle=colour;ctx.shadowColor='rgba(0,0,0,.6)';ctx.shadowBlur=15;ctx.beginPath();ctx.arc(this.pointer.x,this.pointer.y,28,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;}
            this.drawFurnace(this.mixHeat,true);
        }

        drawAssembly() {
            const ctx=this.ctx,pieces=this.assemblyPieces();
            ctx.save();ctx.globalAlpha=.23;ctx.strokeStyle='#9ab2ab';ctx.lineWidth=3;ctx.setLineDash([9,7]);this.rounded(this.w*.34,this.h*.34,this.w*.42,this.h*.11,7,null,'#9ab2ab',3);ctx.beginPath();ctx.moveTo(this.w*.55,this.h*.44);ctx.lineTo(this.w*.72,this.h*.44);ctx.lineTo(this.w*.68,this.h*.72);ctx.lineTo(this.w*.53,this.h*.72);ctx.closePath();ctx.stroke();ctx.setLineDash([]);ctx.restore();
            for(const [name,piece] of Object.entries(pieces)){const placed=this.assembly[name],rect=placed?piece.target:piece.source;if(this.drag===name)continue;this.drawPart(name,rect,placed?'#727d77':'#a97a48');}
            if(this.drag)this.drawPart(this.drag,{x:this.pointer.x-60,y:this.pointer.y-24,w:120,h:48},'#d19a55');
        }

        drawPart(name,rect,colour) {
            const ctx=this.ctx;ctx.fillStyle=colour;ctx.strokeStyle='#c9d0cb';ctx.lineWidth=2;
            if(name==='barrel'){this.rounded(rect.x,rect.y+rect.h*.25,rect.w,rect.h*.5,6,colour,'#c9d0cb',2);ctx.fillStyle='#1a201e';ctx.beginPath();ctx.arc(rect.x+rect.w-7,rect.y+rect.h*.5,6,0,Math.PI*2);ctx.fill();}
            else if(name==='magazine'){ctx.beginPath();ctx.moveTo(rect.x+rect.w*.2,rect.y);ctx.lineTo(rect.x+rect.w*.85,rect.y);ctx.lineTo(rect.x+rect.w*.7,rect.y+rect.h);ctx.lineTo(rect.x,rect.y+rect.h);ctx.closePath();ctx.fill();ctx.stroke();}
            else{ctx.beginPath();ctx.moveTo(rect.x+rect.w*.14,rect.y);ctx.lineTo(rect.x+rect.w,rect.y);ctx.lineTo(rect.x+rect.w*.78,rect.y+rect.h);ctx.lineTo(rect.x,rect.y+rect.h);ctx.closePath();ctx.fill();ctx.stroke();}
        }

        drawTightening() {
            const ctx=this.ctx;this.drawPart('barrel',this.rect(.34,.34,.42,.11),'#69736e');this.drawPart('stock',this.rect(.53,.43,.19,.29),'#626d67');this.drawPart('magazine',this.rect(.57,.53,.08,.18),'#4c5752');const points=this.screwPoints();
            points.forEach((point,index)=>{ctx.save();ctx.translate(point.x,point.y);ctx.fillStyle=this.screws[index]?'#55745f':'#c59a58';ctx.beginPath();ctx.arc(0,0,13,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#ead09b';ctx.lineWidth=2;ctx.stroke();ctx.strokeStyle='#302a20';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(-7,0);ctx.lineTo(7,0);ctx.stroke();ctx.restore();});
            if(this.activeScrew!==null){const p=points[this.activeScrew];ctx.save();ctx.translate(p.x+15,p.y-58);ctx.rotate(-.45+this.screwProgress*8);this.rounded(-12,-30,24,55,7,'#9f382b','#e16c59',2);ctx.fillStyle='#bfc6c2';ctx.fillRect(-3,22,6,48);ctx.restore();}
        }

        render() {
            this.resize();this.background();const ctx=this.ctx;
            if(this.state==='metal_heat')this.drawFurnace(this.heat);
            else if(['metal_pour','metal_cool','metal_extract'].includes(this.state)){const cool=this.state==='metal_cool'||this.state==='metal_extract'?this.cool:0;this.drawMold(this.barrelMold(),'barrel',this.barrelFill,cool);this.drawMold(this.magazineMold(),'magazine',this.magFill,cool);this.drawLadle();if(this.extracted.barrel){ctx.fillStyle='rgba(8,12,12,.75)';const r=this.barrelMold();ctx.fillRect(r.x,r.y,r.w,r.h);}if(this.extracted.magazine){ctx.fillStyle='rgba(8,12,12,.75)';const r=this.magazineMold();ctx.fillRect(r.x,r.y,r.w,r.h);}}
            else if(this.state==='mix_load')this.drawBins();
            else if(this.state==='mix_heat')this.drawFurnace(this.mixHeat,true);
            else if(['stock_pour','stock_cool','stock_extract'].includes(this.state)){this.drawMold(this.stockMold(),'stock',this.stockFill,this.state==='stock_pour'?0:this.stockCool);this.drawLadle();}
            else if(this.state==='assembly')this.drawAssembly();
            else this.drawTightening();
        }

        destroy() {
            removeEventListener('pointerdown',this.down);removeEventListener('pointermove',this.move);removeEventListener('pointerup',this.up);
        }
    }
    window.CraftArmForge = CraftArmForge;
})();
