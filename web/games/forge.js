(() => {
    class CraftArmForge {
        constructor(canvas, host, options = {}) {
            this.canvas = canvas;
            this.ctx = canvas.getContext('2d', { alpha: false });
            this.host = host;
            this.mode = options.mode === 'ammo' ? 'ammo' : 'weapon';
            this.state = this.mode === 'ammo' ? 'ammo_load' : 'weapon_load';
            this.pointer = { x: innerWidth / 2, y: innerHeight / 2 };
            this.holding = false;
            this.drag = null;
            this.lastTime = 0;
            this.audio = null;
            this.destroyed = false;
            this.heat = 0;
            this.loaded = { scrap: 0, powder: false, military: false, ammoMilitary: 0 };
            this.fill = { barrel: 0, magazine: 0, stock: 0, cases: Array(6).fill(0), powder: Array(6).fill(0) };
            this.cool = 0;
            this.extracted = { barrel: false, magazine: false, stock: false, cases: Array(6).fill(false) };
            this.assembly = { barrel: false, stock: false, magazine: false };
            this.screws = [false, false, false];
            this.activeScrew = null;
            this.screwProgress = 0;
            this.images = {};
            this.loadImages();
            this.bind();
            this.describe();
        }

        loadImages() {
            for (const [name, src] of Object.entries({ bench: 'assets/workbench.jpg', pistol: 'assets/sns-pistol.png', ammo: 'assets/ammo-45.png' })) {
                const image = new Image(); image.src = src; this.images[name] = image;
            }
        }

        resize() {
            const ratio = Math.min(devicePixelRatio || 1, 2), width = Math.floor(innerWidth * ratio), height = Math.floor(innerHeight * ratio);
            if (this.canvas.width !== width || this.canvas.height !== height) {
                this.canvas.width = width; this.canvas.height = height;
                this.canvas.style.width = `${innerWidth}px`; this.canvas.style.height = `${innerHeight}px`;
            }
            this.ctx.setTransform(ratio, 0, 0, ratio, 0, 0); this.w = innerWidth; this.h = innerHeight;
        }

        beep(frequency = 440, duration = .08) {
            try {
                this.audio ||= new (AudioContext || webkitAudioContext)();
                const osc = this.audio.createOscillator(), gain = this.audio.createGain();
                osc.type = 'triangle'; osc.frequency.value = frequency; gain.gain.setValueAtTime(.035, this.audio.currentTime);
                gain.gain.exponentialRampToValueAtTime(.001, this.audio.currentTime + duration);
                osc.connect(gain); gain.connect(this.audio.destination); osc.start(); osc.stop(this.audio.currentTime + duration);
            } catch (_) {}
        }

        describe() {
            const descriptions = {
                weapon_load: [1, 'Chargement du creuset', 'Glissez trois morceaux de ferraille dans le creuset.'],
                weapon_heat: [2, 'Fonte de la ferraille', 'Maintenez la poignée du four jusqu’à obtenir un métal liquide.'],
                weapon_pour: [3, 'Moulage du canon et du chargeur', 'Prenez le creuset et maintenez-le au-dessus de chaque empreinte.'],
                weapon_cool: [4, 'Refroidissement des pièces', 'Laissez le canon et le chargeur se solidifier.'],
                weapon_extract: [5, 'Démoulage', 'Cliquez sur chaque pièce refroidie pour la sortir du moule.'],
                composite_load: [6, 'Préparation du composite', 'Glissez séparément la poudre et le matériel militaire dans le creuset.'],
                composite_heat: [7, 'Fusion du composite', 'Maintenez la poignée du four pour homogénéiser le mélange.'],
                stock_pour: [8, 'Moulage de la crosse', 'Prenez le creuset et versez le composite dans l’empreinte.'],
                stock_cool: [9, 'Refroidissement de la crosse', 'Attendez la solidification complète.'],
                stock_extract: [10, 'Démoulage de la crosse', 'Cliquez sur la pièce refroidie pour la réserver.'],
                assembly: [11, 'Assemblage du SNS Pistol', 'Glissez le canon, la crosse et le chargeur sur le plan de montage.'],
                tighten: [12, 'Serrage final', 'Cliquez sur les trois vis et laissez le tournevis travailler.'],
                ammo_load: [1, 'Préparation du laiton', 'Glissez deux morceaux de matériel militaire dans le creuset.'],
                ammo_heat: [2, 'Fonte du laiton', 'Maintenez la poignée du four jusqu’à fusion complète.'],
                ammo_pour: [3, 'Moulage des six douilles', 'Prenez le creuset et remplissez les six empreintes.'],
                ammo_cool: [4, 'Refroidissement des douilles', 'Laissez les six douilles se solidifier.'],
                ammo_extract: [5, 'Extraction des douilles', 'Cliquez sur chaque douille refroidie.'],
                ammo_powder: [6, 'Chargement de la poudre', 'Prenez le doseur puis maintenez-le au-dessus de chaque douille.'],
                done: [this.mode === 'ammo' ? 6 : 12, 'Contrôle final', 'La fabrication est terminée.']
            };
            const value = descriptions[this.state]; this.host.stage(`${value[0]} / ${this.mode === 'ammo' ? 6 : 12}`, value[1], value[2]); this.updateProgress();
        }

        progressValue() {
            if (this.state === 'weapon_load') return this.loaded.scrap / 3 * 100;
            if (['weapon_heat','composite_heat','ammo_heat'].includes(this.state)) return this.heat;
            if (this.state === 'weapon_pour') return (this.fill.barrel + this.fill.magazine) / 2;
            if (this.state === 'weapon_extract') return (Number(this.extracted.barrel) + Number(this.extracted.magazine)) * 50;
            if (this.state === 'composite_load') return (Number(this.loaded.powder) + Number(this.loaded.military)) * 50;
            if (this.state === 'stock_pour') return this.fill.stock;
            if (this.state === 'stock_extract') return this.extracted.stock ? 100 : 0;
            if (this.state === 'assembly') return Object.values(this.assembly).filter(Boolean).length / 3 * 100;
            if (this.state === 'tighten') return this.screws.filter(Boolean).length / 3 * 100;
            if (this.state === 'ammo_load') return this.loaded.ammoMilitary / 2 * 100;
            if (this.state === 'ammo_pour') return this.fill.cases.reduce((a,b) => a+b, 0) / 6;
            if (this.state === 'ammo_extract') return this.extracted.cases.filter(Boolean).length / 6 * 100;
            if (this.state === 'ammo_powder') return this.fill.powder.reduce((a,b) => a+b, 0) / 6;
            if (this.state.includes('cool')) return this.cool;
            return 100;
        }

        updateProgress() { const value = this.progressValue(); this.host.progress(value, `${Math.round(value)}%`); }
        change(state, delay = 0) {
            const apply = () => { if (this.destroyed) return; this.state = state; this.holding = false; this.drag = null; this.describe(); this.beep(520, .1); };
            delay ? setTimeout(apply, delay) : apply();
        }
        finish() { this.change('done'); setTimeout(() => { if (!this.destroyed) this.host.success(); }, 650); }

        rect(x,y,w,h){return{x:this.w*x,y:this.h*y,w:this.w*w,h:this.h*h}}
        inside(r,x=this.pointer.x,y=this.pointer.y){return x>=r.x&&x<=r.x+r.w&&y>=r.y&&y<=r.y+r.h}
        center(r){return{x:r.x+r.w/2,y:r.y+r.h/2}}
        distanceTo(r){const c=this.center(r);return Math.hypot(this.pointer.x-c.x,this.pointer.y-c.y)}
        furnace(){return this.rect(.17,.29,.25,.44)}
        lever(){return this.rect(.22,.61,.12,.075)}
        crucible(){return this.rect(.52,.38,.15,.18)}
        pourCrucible(){return this.rect(.18,.38,.15,.18)}
        scrapTray(){return this.rect(.18,.38,.16,.21)}
        powderTray(){return this.rect(.16,.31,.17,.19)}
        militaryTray(){return this.rect(.16,.56,.17,.19)}
        barrelMold(){return this.rect(.46,.31,.35,.14)}
        magazineMold(){return this.rect(.62,.49,.12,.22)}
        stockMold(){return this.rect(.49,.31,.29,.39)}
        caseMolds(){return Array.from({length:6},(_,i)=>this.rect(.37+i*.078,.38,.054,.27))}
        assemblyPieces(){return{barrel:{source:this.rect(.12,.7,.25,.07),target:this.rect(.4,.31,.36,.11)},stock:{source:this.rect(.43,.68,.12,.2),target:this.rect(.43,.42,.15,.27)},magazine:{source:this.rect(.72,.69,.07,.18),target:this.rect(.49,.5,.065,.17)}}}
        screwPoints(){return[{x:this.w*.5,y:this.h*.45},{x:this.w*.66,y:this.h*.39},{x:this.w*.52,y:this.h*.59}]}

        bind() {
            this.down = event => {
                this.pointer={x:event.clientX,y:event.clientY}; this.holding=true;
                if(this.state==='weapon_load'&&this.loaded.scrap<3&&this.inside(this.scrapTray()))this.drag='scrap';
                else if(this.state==='ammo_load'&&this.loaded.ammoMilitary<2&&this.inside(this.militaryTray()))this.drag='military';
                else if(this.state==='composite_load'){
                    if(!this.loaded.powder&&this.inside(this.powderTray()))this.drag='powder';
                    else if(!this.loaded.military&&this.inside(this.militaryTray()))this.drag='military';
                } else if(['weapon_pour','stock_pour','ammo_pour'].includes(this.state)&&this.inside(this.pourCrucible()))this.drag='crucible';
                else if(this.state==='weapon_extract'){
                    if(!this.extracted.barrel&&this.inside(this.barrelMold()))this.extracted.barrel=true;
                    else if(!this.extracted.magazine&&this.inside(this.magazineMold()))this.extracted.magazine=true;
                    this.updateProgress(); if(this.extracted.barrel&&this.extracted.magazine)this.change('composite_load',450);
                } else if(this.state==='stock_extract'&&this.inside(this.stockMold())){this.extracted.stock=true;this.updateProgress();this.change('assembly',450)}
                else if(this.state==='ammo_extract'){
                    this.caseMolds().forEach((r,i)=>{if(!this.extracted.cases[i]&&this.inside(r))this.extracted.cases[i]=true});
                    this.updateProgress();if(this.extracted.cases.every(Boolean))this.change('ammo_powder',450);
                } else if(this.state==='ammo_powder'&&this.inside(this.powderTray()))this.drag='dispenser';
                else if(this.state==='assembly'){
                    for(const[name,piece]of Object.entries(this.assemblyPieces()))if(!this.assembly[name]&&this.inside(piece.source)){this.drag=name;break}
                } else if(this.state==='tighten'&&this.activeScrew===null){
                    this.screwPoints().forEach((point,i)=>{if(!this.screws[i]&&Math.hypot(event.clientX-point.x,event.clientY-point.y)<30){this.activeScrew=i;this.screwProgress=0}})
                }
            };
            this.move=event=>{this.pointer={x:event.clientX,y:event.clientY}};
            this.up=event=>{
                this.pointer={x:event.clientX,y:event.clientY};this.holding=false;
                if(['weapon_load','ammo_load','composite_load'].includes(this.state)&&this.drag&&this.inside(this.crucible())){
                    if(this.state==='weapon_load')this.loaded.scrap++;
                    else if(this.state==='ammo_load')this.loaded.ammoMilitary++;
                    else this.loaded[this.drag]=true;
                    this.beep(620,.06);this.updateProgress();
                    if(this.state==='weapon_load'&&this.loaded.scrap>=3){this.heat=0;this.change('weapon_heat',300)}
                    else if(this.state==='ammo_load'&&this.loaded.ammoMilitary>=2){this.heat=0;this.change('ammo_heat',300)}
                    else if(this.state==='composite_load'&&this.loaded.powder&&this.loaded.military){this.heat=0;this.change('composite_heat',300)}
                } else if(this.state==='assembly'&&this.drag){
                    const target=this.assemblyPieces()[this.drag].target;
                    if(this.distanceTo(target)<Math.max(target.w,target.h)*.55)this.assembly[this.drag]=true;
                    this.updateProgress();if(Object.values(this.assembly).every(Boolean))this.change('tighten',400);
                }
                this.drag=null;
            };
            addEventListener('pointerdown',this.down);addEventListener('pointermove',this.move);addEventListener('pointerup',this.up);
        }

        update(time) {
            const delta=this.lastTime?Math.min(.05,time-this.lastTime):0;this.lastTime=time;
            if(['weapon_heat','composite_heat','ammo_heat'].includes(this.state)&&this.holding&&this.inside(this.lever())){
                this.heat=Math.min(100,this.heat+delta*31);this.updateProgress();
                if(this.heat>=100)this.change(this.state==='weapon_heat'?'weapon_pour':this.state==='composite_heat'?'stock_pour':'ammo_pour');
            } else if(this.state==='weapon_pour'&&this.drag==='crucible'&&this.holding){
                if(this.inside(this.barrelMold()))this.fill.barrel=Math.min(100,this.fill.barrel+delta*34);
                if(this.inside(this.magazineMold()))this.fill.magazine=Math.min(100,this.fill.magazine+delta*34);
                this.updateProgress();if(this.fill.barrel>=100&&this.fill.magazine>=100){this.cool=0;this.change('weapon_cool')}
            } else if(this.state==='stock_pour'&&this.drag==='crucible'&&this.holding&&this.inside(this.stockMold())){
                this.fill.stock=Math.min(100,this.fill.stock+delta*34);this.updateProgress();if(this.fill.stock>=100){this.cool=0;this.change('stock_cool')}
            } else if(this.state==='ammo_pour'&&this.drag==='crucible'&&this.holding){
                this.caseMolds().forEach((r,i)=>{if(this.inside(r))this.fill.cases[i]=Math.min(100,this.fill.cases[i]+delta*48)});
                this.updateProgress();if(this.fill.cases.every(value=>value>=100)){this.cool=0;this.change('ammo_cool')}
            } else if(this.state.includes('cool')){
                this.cool=Math.min(100,this.cool+delta*23);this.updateProgress();
                if(this.cool>=100)this.change(this.state==='weapon_cool'?'weapon_extract':this.state==='stock_cool'?'stock_extract':'ammo_extract');
            } else if(this.state==='ammo_powder'&&this.drag==='dispenser'&&this.holding){
                this.caseMolds().forEach((r,i)=>{if(this.inside(r))this.fill.powder[i]=Math.min(100,this.fill.powder[i]+delta*52)});
                this.updateProgress();if(this.fill.powder.every(value=>value>=100))this.finish();
            } else if(this.state==='tighten'&&this.activeScrew!==null){
                this.screwProgress=Math.min(1,this.screwProgress+delta/1.05);
                if(this.screwProgress>=1){this.screws[this.activeScrew]=true;this.activeScrew=null;this.screwProgress=0;this.updateProgress();this.beep(700,.08);if(this.screws.every(Boolean))this.finish()}
            }
        }

        rounded(x,y,w,h,r,fill,stroke,width=1){const c=this.ctx;c.beginPath();c.roundRect(x,y,w,h,r);if(fill){c.fillStyle=fill;c.fill()}if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke()}}
        label(text,x,y,align='center',size=10,colour='#d9dfdc'){const c=this.ctx;c.fillStyle=colour;c.font=`800 ${size}px Inter, sans-serif`;c.textAlign=align;c.fillText(text,x,y)}
        background(){const c=this.ctx;if(this.images.bench.complete)c.drawImage(this.images.bench,0,0,this.w,this.h);else{c.fillStyle='#1a120d';c.fillRect(0,0,this.w,this.h)}c.fillStyle='rgba(4,7,7,.13)';c.fillRect(0,0,this.w,this.h)}
        metalGradient(x,y,w,h,hot=0){const g=this.ctx.createLinearGradient(x,y,x+w,y+h);g.addColorStop(0,hot>0?`rgb(255,${80+hot},35)`:'#7d8580');g.addColorStop(.45,hot>0?'#dd4d1f':'#303634');g.addColorStop(1,'#111614');return g}

        drawTray(r,type,count=1){const c=this.ctx;this.rounded(r.x,r.y,r.w,r.h,12,'rgba(25,28,26,.94)','#82705a',3);this.rounded(r.x+9,r.y+9,r.w-18,r.h-18,8,'rgba(4,7,7,.88)','#3b403d',1);const colours={scrap:'#8f9690',powder:'#b99c5d',military:'#65715e'};c.fillStyle=colours[type];for(let i=0;i<Math.max(1,count*4);i++){const px=r.x+25+(i%4)*(r.w-50)/3,py=r.y+30+Math.floor(i/4)*22;if(type==='powder'){c.beginPath();c.arc(px,py,5+(i%3),0,Math.PI*2);c.fill()}else{c.save();c.translate(px,py);c.rotate((i%3-.8)*.35);this.rounded(-14,-6,28,12,3,colours[type],'#a9a99d',1);c.restore()}}this.label(type==='scrap'?'FERRAILLE':type==='powder'?'POUDRE À CANON':'MATÉRIEL MILITAIRE',r.x+r.w/2,r.y+r.h-14)}

        drawCrucible(r,value=this.heat,mixed=false){const c=this.ctx;c.save();c.shadowColor='rgba(0,0,0,.65)';c.shadowBlur=18;this.rounded(r.x,r.y,r.w,r.h,10,'#292e2b','#a4aaa5',3);c.shadowBlur=0;c.fillStyle=value>5?`rgb(255,${Math.round(74+value)},35)`:'#555c58';c.beginPath();c.ellipse(r.x+r.w/2,r.y+r.h*.28,r.w*.37,r.h*.16,0,0,Math.PI*2);c.fill();if(mixed){c.fillStyle='rgba(238,199,101,.7)';for(let i=0;i<10;i++){c.beginPath();c.arc(r.x+22+(i%5)*20,r.y+22+Math.floor(i/5)*15,3,0,Math.PI*2);c.fill()}}c.fillStyle='#79817c';c.fillRect(r.x+r.w-4,r.y+r.h*.38,r.w*.62,12);c.restore();this.label('CREUSET',r.x+r.w/2,r.y+r.h-13)}

        drawFurnace(){const c=this.ctx,r=this.furnace(),lever=this.lever();this.rounded(r.x,r.y,r.w,r.h,16,'#242925','#747c76',3);this.rounded(r.x+18,r.y+17,r.w-36,r.h*.42,10,'#080a09','#4e5651',2);const glow=c.createRadialGradient(r.x+r.w/2,r.y+r.h*.25,4,r.x+r.w/2,r.y+r.h*.25,r.w*.34);glow.addColorStop(0,`rgba(255,226,132,${.28+this.heat/145})`);glow.addColorStop(.38,`rgba(244,77,23,${.2+this.heat/160})`);glow.addColorStop(1,'rgba(70,14,5,0)');c.fillStyle=glow;c.fillRect(r.x+12,r.y+10,r.w-24,r.h*.48);this.drawCrucible({x:r.x+r.w*.27,y:r.y+r.h*.19,w:r.w*.46,h:r.h*.27},this.heat,this.state==='composite_heat');const active=this.holding&&this.inside(lever);this.rounded(lever.x,lever.y,lever.w,lever.h,8,active?'#b34b2c':'#603127',active?'#ffc07a':'#a86a50',2);this.label('MAINTENIR',lever.x+lever.w/2,lever.y+lever.h/2+4);this.label(`${Math.round(this.heat)}°`,r.x+r.w/2,r.y+r.h-21,'center',11,'#d0a369')}

        drawMold(r,type,fill,cool=this.cool){const c=this.ctx;this.rounded(r.x,r.y,r.w,r.h,11,'#313633','#777f79',3);this.rounded(r.x+10,r.y+10,r.w-20,r.h-20,8,'#0b0e0d','#1c211f',2);const hot=Math.max(0,1-cool/100),colour=fill>0?`rgb(${Math.round(110+145*hot)},${Math.round(112-47*hot)},${Math.round(100-62*hot)})`:'#111614';c.fillStyle=colour;c.shadowColor=fill>0&&hot>.2?'#ff5627':'transparent';c.shadowBlur=16*hot;if(type==='barrel'){this.rounded(r.x+r.w*.08,r.y+r.h*.34,r.w*.84,r.h*.31,7,colour,'#c1c8c2',1);c.fillRect(r.x+r.w*.71,r.y+r.h*.27,r.w*.14,r.h*.45)}else if(type==='magazine'){c.beginPath();c.moveTo(r.x+r.w*.25,r.y+r.h*.1);c.lineTo(r.x+r.w*.76,r.y+r.h*.1);c.lineTo(r.x+r.w*.67,r.y+r.h*.9);c.lineTo(r.x+r.w*.17,r.y+r.h*.9);c.closePath();c.fill();c.stroke()}else{c.beginPath();c.moveTo(r.x+r.w*.18,r.y+r.h*.08);c.lineTo(r.x+r.w*.82,r.y+r.h*.08);c.lineTo(r.x+r.w*.69,r.y+r.h*.91);c.lineTo(r.x+r.w*.08,r.y+r.h*.91);c.closePath();c.fill();c.stroke()}c.shadowBlur=0}

        drawCaseMolds(values,extracted=false){const c=this.ctx;this.caseMolds().forEach((r,i)=>{this.rounded(r.x,r.y,r.w,r.h,8,'#303531','#757c76',2);this.rounded(r.x+7,r.y+7,r.w-14,r.h-14,6,'#090c0b','#171b19',1);if(!extracted||!this.extracted.cases[i]){const hot=Math.max(0,1-this.cool/100),colour=values[i]>0?`rgb(${Math.round(190+55*hot)},${Math.round(150-55*hot)},${Math.round(62-20*hot)})`:'#121614';this.rounded(r.x+r.w*.3,r.y+r.h*.14,r.w*.4,r.h*.72,r.w*.18,colour,'#d8b56b',1)}});this.label('MOULE À DOUILLES',this.w*.6,this.h*.71)}
        drawPourTool(){if(this.drag!=='crucible')return;const r={x:this.pointer.x-65,y:this.pointer.y-68,w:130,h:95};this.drawCrucible(r,100,this.state==='stock_pour');const c=this.ctx;c.strokeStyle='#ff742d';c.lineWidth=7;c.beginPath();c.moveTo(this.pointer.x,this.pointer.y+8);c.lineTo(this.pointer.x,this.pointer.y+48);c.stroke();c.fillStyle='rgba(255,152,60,.7)';for(let i=0;i<5;i++){c.beginPath();c.arc(this.pointer.x+(i-2)*5,this.pointer.y+51+(i%2)*6,3,0,Math.PI*2);c.fill()}}
        drawDraggedMaterial(){if(!['scrap','powder','military'].includes(this.drag))return;const c=this.ctx,colour=this.drag==='powder'?'#b99c5d':this.drag==='military'?'#65715e':'#929993';c.save();c.translate(this.pointer.x,this.pointer.y);c.rotate(-.18);c.shadowColor='#000';c.shadowBlur=16;if(this.drag==='powder'){c.fillStyle=colour;c.beginPath();c.arc(0,0,27,0,Math.PI*2);c.fill()}else this.rounded(-31,-13,62,26,5,colour,'#c2c5bc',2);c.restore()}

        drawAssembly(){const c=this.ctx,pieces=this.assemblyPieces();c.save();c.globalAlpha=.18;if(this.images.pistol.complete)c.drawImage(this.images.pistol,this.w*.36,this.h*.24,this.w*.43,this.h*.46);c.restore();for(const[name,p]of Object.entries(pieces)){if(this.drag===name)continue;const r=this.assembly[name]?p.target:p.source;this.drawPart(name,r,this.assembly[name]?'#59625e':'#b57d42')}if(this.drag)this.drawPart(this.drag,{x:this.pointer.x-70,y:this.pointer.y-30,w:140,h:60},'#d49a55')}
        drawPart(name,r,colour){const c=this.ctx;c.fillStyle=colour;c.strokeStyle='#d2d5cf';c.lineWidth=2;if(name==='barrel'){this.rounded(r.x,r.y+r.h*.24,r.w,r.h*.52,6,colour,'#d2d5cf',2);c.fillStyle='#101513';c.beginPath();c.arc(r.x+r.w-7,r.y+r.h*.5,6,0,Math.PI*2);c.fill()}else if(name==='magazine'){c.beginPath();c.moveTo(r.x+r.w*.18,r.y);c.lineTo(r.x+r.w*.86,r.y);c.lineTo(r.x+r.w*.7,r.y+r.h);c.lineTo(r.x,r.y+r.h);c.closePath();c.fill();c.stroke()}else{c.beginPath();c.moveTo(r.x+r.w*.12,r.y);c.lineTo(r.x+r.w,r.y);c.lineTo(r.x+r.w*.76,r.y+r.h);c.lineTo(r.x,r.y+r.h);c.closePath();c.fill();c.stroke()}}
        drawTighten(){const c=this.ctx;if(this.images.pistol.complete)c.drawImage(this.images.pistol,this.w*.35,this.h*.24,this.w*.44,this.h*.48);this.screwPoints().forEach((p,i)=>{c.fillStyle=this.screws[i]?'#668871':'#c79a52';c.beginPath();c.arc(p.x,p.y,12,0,Math.PI*2);c.fill();c.strokeStyle='#efd197';c.lineWidth=2;c.stroke();c.strokeStyle='#2e291f';c.lineWidth=3;c.beginPath();c.moveTo(p.x-7,p.y);c.lineTo(p.x+7,p.y);c.stroke()});if(this.activeScrew!==null){const p=this.screwPoints()[this.activeScrew];c.save();c.translate(p.x+18,p.y-58);c.rotate(-.4+this.screwProgress*9);this.rounded(-13,-31,26,55,7,'#a43e2e','#e37864',2);c.fillStyle='#c5cbc7';c.fillRect(-3,20,6,50);c.restore()}}

        drawAmmoPowder(){
            const c=this.ctx;this.drawTray(this.powderTray(),'powder',6);
            this.caseMolds().forEach((r,i)=>{
                const x=r.x+r.w*.25,y=r.y+r.h*.2,w=r.w*.5,h=r.h*.64;
                const brass=c.createLinearGradient(x,0,x+w,0);brass.addColorStop(0,'#8f6321');brass.addColorStop(.28,'#e6b857');brass.addColorStop(.56,'#ffd77b');brass.addColorStop(1,'#8a5d1d');
                this.rounded(x,y,w,h,w*.18,brass,'#f0cd7a',2);
                c.fillStyle='#3b2817';c.beginPath();c.ellipse(x+w/2,y+3,w*.38,5,0,0,Math.PI*2);c.fill();
                c.fillStyle='#6d491d';c.fillRect(x-3,y+h-10,w+6,7);c.fillStyle='#c3923e';c.fillRect(x-5,y+h-5,w+10,5);
                const powderHeight=(h-16)*this.fill.powder[i]/100;c.fillStyle='rgba(68,45,24,.88)';c.fillRect(x+4,y+h-12-powderHeight,w-8,powderHeight);
            });
            if(this.drag==='dispenser'){
                c.save();c.translate(this.pointer.x,this.pointer.y-45);this.rounded(-34,-27,68,54,8,'#8b7046','#d6bf83',2);c.fillStyle='#30271c';c.beginPath();c.ellipse(0,-7,23,11,0,0,Math.PI*2);c.fill();c.fillStyle='#9b7d44';c.fillRect(-7,23,14,58);c.restore();
                c.fillStyle='#b79b60';for(let i=0;i<7;i++){c.beginPath();c.arc(this.pointer.x+(i-3)*4,this.pointer.y+42+(i%3)*6,2,0,Math.PI*2);c.fill()}
            }
        }

        render() {
            this.resize();this.background();
            if(this.state==='weapon_load'){this.drawTray(this.scrapTray(),'scrap',3-this.loaded.scrap);this.drawCrucible(this.crucible(),0);this.drawDraggedMaterial()}
            else if(['weapon_heat','composite_heat','ammo_heat'].includes(this.state))this.drawFurnace();
            else if(['weapon_pour','weapon_cool','weapon_extract'].includes(this.state)){this.drawMold(this.barrelMold(),'barrel',this.fill.barrel);this.drawMold(this.magazineMold(),'magazine',this.fill.magazine);if(this.state==='weapon_pour')this.drawCrucible(this.pourCrucible(),100);this.drawPourTool()}
            else if(this.state==='composite_load'){this.drawTray(this.powderTray(),'powder',this.loaded.powder?0:2);this.drawTray(this.militaryTray(),'military',this.loaded.military?0:2);this.drawCrucible(this.crucible(),0,true);this.drawDraggedMaterial()}
            else if(['stock_pour','stock_cool','stock_extract'].includes(this.state)){this.drawMold(this.stockMold(),'stock',this.fill.stock);if(this.state==='stock_pour')this.drawCrucible(this.pourCrucible(),100,true);this.drawPourTool()}
            else if(this.state==='assembly')this.drawAssembly();
            else if(this.state==='tighten'||(this.state==='done'&&this.mode==='weapon'))this.drawTighten();
            else if(this.state==='ammo_load'){this.drawTray(this.militaryTray(),'military',2-this.loaded.ammoMilitary);this.drawCrucible(this.crucible(),0);this.drawDraggedMaterial()}
            else if(['ammo_pour','ammo_cool','ammo_extract'].includes(this.state)){this.drawCaseMolds(this.fill.cases,this.state==='ammo_extract');if(this.state==='ammo_pour')this.drawCrucible(this.pourCrucible(),100);this.drawPourTool()}
            else if(this.state==='ammo_powder'||this.state==='done')this.drawAmmoPowder();
        }

        destroy(){this.destroyed=true;removeEventListener('pointerdown',this.down);removeEventListener('pointermove',this.move);removeEventListener('pointerup',this.up)}
    }
    window.CraftArmForge=CraftArmForge;
})();
