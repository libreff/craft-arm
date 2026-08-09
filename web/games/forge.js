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
            this.animTime = 0;
            this.images = {};
            this.loadImages();
            this.bind();
            this.describe();
        }

        loadImages() {
            for (const [name, src] of Object.entries({ bench: 'assets/workbench.jpg', pistol: 'assets/sns-pistol.png', ammo: 'assets/ammo-45.png', screwdriver: 'assets/screwdriver.png' })) {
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
                weapon_furnace_load: [2, 'Mise au four', 'Prenez le creuset et glissez-le dans la chambre du four.'],
                weapon_heat: [3, 'Fonte de la ferraille', 'Maintenez le bouton du four jusqu’à obtenir un métal liquide.'],
                weapon_furnace_extract: [4, 'Sortie du creuset', 'Sortez le creuset incandescent et posez-le sur la zone de coulée.'],
                weapon_pour: [5, 'Moulage du canon et du chargeur', 'Prenez le creuset et maintenez-le au-dessus de chaque empreinte.'],
                weapon_cool: [6, 'Refroidissement des pièces', 'Laissez le canon et le chargeur se solidifier.'],
                weapon_extract: [7, 'Démoulage', 'Cliquez sur chaque pièce refroidie pour la sortir du moule.'],
                composite_load: [8, 'Préparation du composite', 'Glissez séparément la poudre et le matériel militaire dans le creuset.'],
                composite_furnace_load: [9, 'Mise au four du composite', 'Glissez le creuset chargé dans la chambre du four.'],
                composite_heat: [10, 'Fusion du composite', 'Maintenez le bouton du four pour homogénéiser le mélange.'],
                composite_furnace_extract: [11, 'Sortie du composite', 'Sortez le creuset et posez-le sur la zone de coulée.'],
                stock_pour: [12, 'Moulage de la carcasse', 'Prenez le creuset et versez le composite dans l’empreinte.'],
                stock_cool: [13, 'Refroidissement de la carcasse', 'Attendez la solidification complète.'],
                stock_extract: [14, 'Démoulage de la carcasse', 'Cliquez sur la pièce refroidie pour la réserver.'],
                assembly: [15, 'Assemblage du SNS Pistol', 'Glissez les véritables composants sur le plan de montage.'],
                tighten: [16, 'Serrage final', 'Cliquez sur les trois vis du modèle pour effectuer le serrage.'],
                ammo_load: [1, 'Préparation du laiton', 'Glissez deux morceaux de matériel militaire dans le creuset.'],
                ammo_furnace_load: [2, 'Mise au four du laiton', 'Glissez le creuset dans la chambre du four.'],
                ammo_heat: [3, 'Fonte du laiton', 'Maintenez le bouton du four jusqu’à fusion complète.'],
                ammo_furnace_extract: [4, 'Sortie du laiton', 'Sortez le creuset et posez-le sur la zone de coulée.'],
                ammo_pour: [5, 'Moulage des six douilles', 'Prenez le creuset et remplissez les six empreintes.'],
                ammo_cool: [6, 'Refroidissement des douilles', 'Laissez les six douilles se solidifier.'],
                ammo_extract: [7, 'Extraction des douilles', 'Cliquez sur chaque douille refroidie.'],
                ammo_powder: [8, 'Chargement de la poudre', 'Prenez un sachet sur le tas puis versez dans chaque douille.'],
                done: [this.mode === 'ammo' ? 8 : 16, 'Contrôle final', 'La fabrication est terminée.']
            };
            const value = descriptions[this.state]; this.host.stage(`${value[0]} / ${this.mode === 'ammo' ? 8 : 16}`, value[1], value[2]); this.updateProgress();
        }

        progressValue() {
            if (this.state.includes('furnace_load') || this.state.includes('furnace_extract')) return 0;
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
        furnaceChamber(){return this.rect(.42,.26,.31,.38)}
        furnacePad(){return this.rect(.16,.4,.17,.2)}
        furnaceButton(){return this.rect(.48,.67,.19,.075)}
        scrapTray(){return this.rect(.18,.38,.16,.21)}
        powderTray(){return this.rect(.16,.31,.17,.19)}
        militaryTray(){return this.rect(.16,.56,.17,.19)}
        barrelMold(){return this.rect(.46,.31,.35,.14)}
        magazineMold(){return this.rect(.62,.49,.12,.22)}
        stockMold(){return this.rect(.49,.31,.29,.39)}
        caseMolds(){return Array.from({length:6},(_,i)=>this.rect(.37+i*.078,.38,.054,.27))}
        assemblyPieces(){return{barrel:{source:this.rect(.1,.7,.3,.11),target:this.rect(.41,.32,.32,.1)},stock:{source:this.rect(.43,.64,.17,.25),target:this.rect(.412,.398,.15,.255)},magazine:{source:this.rect(.73,.67,.085,.21),target:this.rect(.465,.47,.065,.18)}}}
        screwPoints(){return[{x:this.w*.508,y:this.h*.427},{x:this.w*.49,y:this.h*.604},{x:this.w*.57,y:this.h*.414}]}

        bind() {
            this.down = event => {
                this.pointer={x:event.clientX,y:event.clientY}; this.holding=true;
                if(this.state==='weapon_load'&&this.loaded.scrap<3&&this.inside(this.scrapTray()))this.drag='scrap';
                else if(this.state==='ammo_load'&&this.loaded.ammoMilitary<2&&this.inside(this.militaryTray()))this.drag='military';
                else if(this.state==='composite_load'){
                    if(!this.loaded.powder&&this.inside(this.powderTray()))this.drag='powder';
                    else if(!this.loaded.military&&this.inside(this.militaryTray()))this.drag='military';
                } else if(this.state.includes('furnace_load')&&this.inside(this.furnacePad()))this.drag='crucible';
                else if(this.state.includes('furnace_extract')&&this.inside(this.furnaceChamber()))this.drag='crucible';
                else if(['weapon_pour','stock_pour','ammo_pour'].includes(this.state)&&this.inside(this.pourCrucible()))this.drag='crucible';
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
                if(this.state.includes('furnace_load')&&this.drag==='crucible'&&this.inside(this.furnaceChamber())){
                    const next=this.state==='weapon_furnace_load'?'weapon_heat':this.state==='composite_furnace_load'?'composite_heat':'ammo_heat';this.heat=0;this.change(next,250);
                } else if(this.state.includes('furnace_extract')&&this.drag==='crucible'&&this.inside(this.furnacePad())){
                    const next=this.state==='weapon_furnace_extract'?'weapon_pour':this.state==='composite_furnace_extract'?'stock_pour':'ammo_pour';this.change(next,250);
                } else if(['weapon_load','ammo_load','composite_load'].includes(this.state)&&this.drag&&this.inside(this.crucible())){
                    if(this.state==='weapon_load')this.loaded.scrap++;
                    else if(this.state==='ammo_load')this.loaded.ammoMilitary++;
                    else this.loaded[this.drag]=true;
                    this.beep(620,.06);this.updateProgress();
                    if(this.state==='weapon_load'&&this.loaded.scrap>=3){this.change('weapon_furnace_load',300)}
                    else if(this.state==='ammo_load'&&this.loaded.ammoMilitary>=2){this.change('ammo_furnace_load',300)}
                    else if(this.state==='composite_load'&&this.loaded.powder&&this.loaded.military){this.change('composite_furnace_load',300)}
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
            this.animTime=time;
            if(['weapon_heat','composite_heat','ammo_heat'].includes(this.state)&&this.holding&&this.inside(this.furnaceButton())){
                this.heat=Math.min(100,this.heat+delta*31);this.updateProgress();
                if(this.heat>=100)this.change(this.state==='weapon_heat'?'weapon_furnace_extract':this.state==='composite_heat'?'composite_furnace_extract':'ammo_furnace_extract');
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

        drawTray(r,type,count=1){
            const c=this.ctx;this.rounded(r.x,r.y,r.w,r.h,12,'rgba(25,28,26,.94)','#82705a',3);this.rounded(r.x+9,r.y+9,r.w-18,r.h-18,8,'rgba(4,7,7,.88)','#3b403d',1);
            if(type==='powder'){
                const heap=c.createRadialGradient(r.x+r.w*.5,r.y+r.h*.57,3,r.x+r.w*.5,r.y+r.h*.57,r.w*.36);heap.addColorStop(0,'#c6a366');heap.addColorStop(.5,'#8c7044');heap.addColorStop(1,'rgba(58,43,27,0)');c.fillStyle=heap;c.beginPath();c.ellipse(r.x+r.w*.5,r.y+r.h*.56,r.w*.35,r.h*.24,0,0,Math.PI*2);c.fill();
                c.fillStyle='#c6a86b';for(let i=0;i<80;i++){const angle=i*2.399,rad=(i%13)/13*r.w*.3;c.beginPath();c.arc(r.x+r.w*.5+Math.cos(angle)*rad,r.y+r.h*.56+Math.sin(angle)*rad*.5,1+(i%3)*.45,0,Math.PI*2);c.fill()}
                c.strokeStyle='rgba(226,231,218,.48)';c.fillStyle='rgba(214,221,208,.11)';c.lineWidth=2;c.beginPath();c.moveTo(r.x+r.w*.2,r.y+r.h*.18);c.lineTo(r.x+r.w*.42,r.y+r.h*.13);c.lineTo(r.x+r.w*.49,r.y+r.h*.45);c.lineTo(r.x+r.w*.26,r.y+r.h*.5);c.closePath();c.fill();c.stroke();
            } else {
                const colour=type==='scrap'?'#8f9690':'#65715e';c.fillStyle=colour;for(let i=0;i<Math.max(1,count*4);i++){const px=r.x+25+(i%4)*(r.w-50)/3,py=r.y+30+Math.floor(i/4)*22;c.save();c.translate(px,py);c.rotate((i%3-.8)*.35);this.rounded(-14,-6,28,12,3,colour,'#a9a99d',1);c.restore()}
            }this.label(type==='scrap'?'FERRAILLE':type==='powder'?'POUDRE À CANON':'MATÉRIEL MILITAIRE',r.x+r.w/2,r.y+r.h-14);
        }

        drawCrucible(r,value=this.heat,mixed=false){const c=this.ctx;c.save();c.shadowColor='rgba(0,0,0,.65)';c.shadowBlur=18;this.rounded(r.x,r.y,r.w,r.h,10,'#292e2b','#a4aaa5',3);c.shadowBlur=0;c.fillStyle=value>5?`rgb(255,${Math.round(74+value)},35)`:'#555c58';c.beginPath();c.ellipse(r.x+r.w/2,r.y+r.h*.28,r.w*.37,r.h*.16,0,0,Math.PI*2);c.fill();if(mixed){c.fillStyle='rgba(238,199,101,.7)';for(let i=0;i<10;i++){c.beginPath();c.arc(r.x+22+(i%5)*20,r.y+22+Math.floor(i/5)*15,3,0,Math.PI*2);c.fill()}}c.fillStyle='#79817c';c.fillRect(r.x+r.w-4,r.y+r.h*.38,r.w*.62,12);c.restore();this.label('CREUSET',r.x+r.w/2,r.y+r.h-13)}

        drawFurnace(){
            const c=this.ctx,chamber=this.furnaceChamber(),pad=this.furnacePad(),button=this.furnaceButton();
            const heating=['weapon_heat','composite_heat','ammo_heat'].includes(this.state);
            const loading=this.state.includes('furnace_load'),extracting=this.state.includes('furnace_extract');
            const mixed=this.state.includes('composite');
            c.fillStyle='rgba(16,5,2,.58)';c.fillRect(0,this.h*.12,this.w,this.h*.73);
            const ambient=c.createRadialGradient(chamber.x+chamber.w/2,chamber.y+chamber.h/2,20,chamber.x+chamber.w/2,chamber.y+chamber.h/2,chamber.w*.78);
            ambient.addColorStop(0,`rgba(255,83,20,${.16+this.heat/170})`);ambient.addColorStop(.48,'rgba(116,28,8,.3)');ambient.addColorStop(1,'rgba(20,4,1,0)');c.fillStyle=ambient;c.fillRect(chamber.x-chamber.w*.5,chamber.y-chamber.h*.45,chamber.w*2,chamber.h*1.9);
            const casing=c.createLinearGradient(chamber.x,chamber.y,chamber.x+chamber.w,chamber.y+chamber.h);casing.addColorStop(0,'#66635b');casing.addColorStop(.2,'#282b28');casing.addColorStop(.75,'#111412');casing.addColorStop(1,'#57564f');
            this.rounded(chamber.x-28,chamber.y-25,chamber.w+56,chamber.h+50,20,casing,'#96948a',4);
            this.rounded(chamber.x,chamber.y,chamber.w,chamber.h,12,'#060706','#4d504b',3);
            const interior=c.createRadialGradient(chamber.x+chamber.w/2,chamber.y+chamber.h*.57,8,chamber.x+chamber.w/2,chamber.y+chamber.h*.55,chamber.w*.52);
            interior.addColorStop(0,`rgba(255,220,106,${.24+this.heat/125})`);interior.addColorStop(.35,`rgba(242,77,19,${.3+this.heat/145})`);interior.addColorStop(1,'rgba(39,5,1,.92)');c.fillStyle=interior;c.fillRect(chamber.x+6,chamber.y+6,chamber.w-12,chamber.h-12);
            c.strokeStyle=`rgba(255,112,42,${.35+this.heat/170})`;c.lineWidth=8;for(let i=0;i<4;i++){c.beginPath();c.arc(chamber.x+chamber.w/2,chamber.y+chamber.h*.54,35+i*24,Math.PI*.13,Math.PI*.87);c.stroke()}
            this.rounded(pad.x-12,pad.y-12,pad.w+24,pad.h+24,13,'rgba(28,28,25,.95)','#807866',3);this.label('ZONE DE POSE',pad.x+pad.w/2,pad.y+pad.h+31,'center',9,'#b9a681');
            if(loading&&this.drag!=='crucible')this.drawCrucible(pad,0,mixed);
            if((heating||extracting)&&this.drag!=='crucible')this.drawCrucible({x:chamber.x+chamber.w*.27,y:chamber.y+chamber.h*.33,w:chamber.w*.46,h:chamber.h*.37},heating?this.heat:100,mixed);
            if(this.drag==='crucible')this.drawCrucible({x:this.pointer.x-75,y:this.pointer.y-65,w:150,h:120},extracting?100:0,mixed);
            if(heating){const active=this.holding&&this.inside(button);this.rounded(button.x,button.y,button.w,button.h,9,active?'#b74327':'#55231a',active?'#ffc07a':'#9b5742',3);this.label('MAINTENIR · CHAUFFER',button.x+button.w/2,button.y+button.h/2+4,'center',10,'#ffe0bc');this.label(`${Math.round(this.heat)} °C`,button.x+button.w+26,button.y+button.h/2+4,'left',12,'#f1b66f')}
        }

        drawPartTexture(name,r,alpha=1,hot=0){
            const c=this.ctx;c.save();c.globalAlpha=alpha;c.shadowColor=hot>0?'#ff4c1f':'rgba(0,0,0,.7)';c.shadowBlur=hot>0?18*hot:10;
            if(this.images.pistol.complete&&name==='barrel')c.drawImage(this.images.pistol,145,175,970,330,r.x,r.y,r.w,r.h);
            else if(this.images.pistol.complete&&name==='stock')c.drawImage(this.images.pistol,155,345,610,760,r.x,r.y,r.w,r.h);
            else{
                const g=c.createLinearGradient(r.x,0,r.x+r.w,0);g.addColorStop(0,'#151918');g.addColorStop(.35,'#707873');g.addColorStop(.55,'#252b28');g.addColorStop(1,'#0b0e0d');
                c.fillStyle=g;c.beginPath();c.moveTo(r.x+r.w*.18,r.y);c.lineTo(r.x+r.w*.86,r.y);c.lineTo(r.x+r.w*.7,r.y+r.h);c.lineTo(r.x,r.y+r.h);c.closePath();c.fill();c.strokeStyle='#9ca39e';c.lineWidth=1;c.stroke();
                c.strokeStyle='rgba(220,225,220,.25)';for(let i=1;i<5;i++){c.beginPath();c.moveTo(r.x+r.w*.14,r.y+r.h*i/6);c.lineTo(r.x+r.w*.75,r.y+r.h*i/6);c.stroke()}
            }c.restore();
        }

        drawMold(r,type,fill,cool=this.cool){
            const c=this.ctx,hot=Math.max(0,1-cool/100);const plate=c.createLinearGradient(r.x,r.y,r.x+r.w,r.y+r.h);plate.addColorStop(0,'#747771');plate.addColorStop(.18,'#292e2b');plate.addColorStop(.72,'#141816');plate.addColorStop(1,'#62645e');
            c.save();c.shadowColor='rgba(0,0,0,.7)';c.shadowBlur=20;this.rounded(r.x,r.y,r.w,r.h,13,plate,'#93958e',3);c.shadowBlur=0;this.rounded(r.x+11,r.y+11,r.w-22,r.h-22,9,'#070908','#303632',3);
            for(const [bx,by] of [[r.x+15,r.y+15],[r.x+r.w-15,r.y+15],[r.x+15,r.y+r.h-15],[r.x+r.w-15,r.y+r.h-15]]){c.fillStyle='#8d8c82';c.beginPath();c.arc(bx,by,5,0,Math.PI*2);c.fill();c.strokeStyle='#292b28';c.beginPath();c.moveTo(bx-3,by-3);c.lineTo(bx+3,by+3);c.stroke()}
            const inner={x:r.x+r.w*.08,y:r.y+r.h*.13,w:r.w*.84,h:r.h*.74};
            if(type==='stock'){inner.x=r.x+r.w*.19;inner.y=r.y+r.h*.08;inner.w=r.w*.62;inner.h=r.h*.84}
            if(type==='magazine'){inner.x=r.x+r.w*.23;inner.y=r.y+r.h*.1;inner.w=r.w*.55;inner.h=r.h*.8}
            if(fill<=0){c.filter='grayscale(1) brightness(.25)';this.drawPartTexture(type,inner,.55,0);c.filter='none'}
            else{this.drawPartTexture(type,inner,.95,hot);c.globalCompositeOperation='source-atop';c.fillStyle=`rgba(255,${Math.round(70+90*(1-hot))},28,${.25+.5*hot})`;c.fillRect(inner.x,inner.y,inner.w,inner.h);c.globalCompositeOperation='source-over'}
            c.restore();
        }

        drawCaseMolds(values,extracted=false){
            const c=this.ctx,molds=this.caseMolds(),first=molds[0],last=molds[molds.length-1];const plate={x:first.x-26,y:first.y-28,w:last.x+last.w-first.x+52,h:first.h+56};
            const steel=c.createLinearGradient(plate.x,plate.y,plate.x+plate.w,plate.y+plate.h);steel.addColorStop(0,'#777973');steel.addColorStop(.16,'#303431');steel.addColorStop(.7,'#151917');steel.addColorStop(1,'#666862');
            c.save();c.shadowColor='rgba(0,0,0,.7)';c.shadowBlur=24;this.rounded(plate.x,plate.y,plate.w,plate.h,16,steel,'#9a9b94',4);c.shadowBlur=0;this.rounded(plate.x+12,plate.y+12,plate.w-24,plate.h-24,11,'#090b0a','#383d39',3);
            molds.forEach((r,i)=>{const cavity={x:r.x+r.w*.27,y:r.y+r.h*.12,w:r.w*.46,h:r.h*.76};const fill=values[i]/100,hot=Math.max(0,1-this.cool/100);c.fillStyle='#020303';this.rounded(cavity.x,cavity.y,cavity.w,cavity.h,cavity.w*.35,'#020303','#4b514d',2);c.strokeStyle='#777b75';c.lineWidth=3;c.beginPath();c.moveTo(cavity.x-4,cavity.y+cavity.h-7);c.lineTo(cavity.x+cavity.w+4,cavity.y+cavity.h-7);c.stroke();
                if((!extracted||!this.extracted.cases[i])&&fill>0){const brass=c.createLinearGradient(cavity.x,0,cavity.x+cavity.w,0);brass.addColorStop(0,hot>.25?'#d4491f':'#80571c');brass.addColorStop(.45,hot>.25?'#ff9c36':'#e8b955');brass.addColorStop(1,hot>.25?'#b63217':'#704816');const height=(cavity.h-4)*fill;c.fillStyle=brass;c.fillRect(cavity.x+2,cavity.y+cavity.h-height-2,cavity.w-4,height);c.fillStyle=hot>.25?'#ffbc55':'#372514';c.beginPath();c.ellipse(cavity.x+cavity.w/2,cavity.y+cavity.h-height,cavity.w*.38,4,0,0,Math.PI*2);c.fill()}
            });
            for(const [x,y] of [[plate.x+18,plate.y+18],[plate.x+plate.w-18,plate.y+18],[plate.x+18,plate.y+plate.h-18],[plate.x+plate.w-18,plate.y+plate.h-18]]){c.fillStyle='#9b998f';c.beginPath();c.arc(x,y,6,0,Math.PI*2);c.fill();c.strokeStyle='#343632';c.beginPath();c.moveTo(x-4,y);c.lineTo(x+4,y);c.stroke()}
            c.restore();
        }
        drawPourTool(){
            if(this.drag!=='crucible')return;const c=this.ctx,r={x:this.pointer.x-72,y:this.pointer.y-76,w:144,h:105};this.drawCrucible(r,100,this.state==='stock_pour');
            const stream=c.createLinearGradient(this.pointer.x-7,0,this.pointer.x+8,0);stream.addColorStop(0,'#b52d12');stream.addColorStop(.38,'#ff7b25');stream.addColorStop(.65,'#ffd06b');stream.addColorStop(1,'#c43a14');
            c.strokeStyle=stream;c.lineWidth=10;c.lineCap='round';c.beginPath();c.moveTo(this.pointer.x,this.pointer.y+10);for(let y=18;y<=70;y+=8)c.lineTo(this.pointer.x+Math.sin(this.animTime*9+y)*2,this.pointer.y+y);c.stroke();c.lineCap='butt';
            c.fillStyle='#ff9a38';for(let i=0;i<9;i++){const phase=(this.animTime*95+i*13)%45;c.beginPath();c.arc(this.pointer.x+(i%3-1)*7+Math.sin(this.animTime*7+i)*3,this.pointer.y+65+phase,2+(i%3),0,Math.PI*2);c.fill()}
            const glow=c.createRadialGradient(this.pointer.x,this.pointer.y+86,2,this.pointer.x,this.pointer.y+86,42);glow.addColorStop(0,'rgba(255,169,56,.42)');glow.addColorStop(1,'rgba(255,70,15,0)');c.fillStyle=glow;c.fillRect(this.pointer.x-45,this.pointer.y+40,90,90);
        }
        drawDraggedMaterial(){if(!['scrap','powder','military'].includes(this.drag))return;const c=this.ctx,colour=this.drag==='military'?'#65715e':'#929993';c.save();c.translate(this.pointer.x,this.pointer.y);c.rotate(-.18);c.shadowColor='#000';c.shadowBlur=16;if(this.drag==='powder'){c.fillStyle='rgba(221,226,216,.2)';c.strokeStyle='rgba(235,240,230,.72)';c.lineWidth=2;c.beginPath();c.moveTo(-30,-38);c.lineTo(27,-34);c.lineTo(34,37);c.lineTo(-27,40);c.closePath();c.fill();c.stroke();c.fillStyle='#a98a52';c.beginPath();c.moveTo(-25,7);c.quadraticCurveTo(0,-2,29,10);c.lineTo(32,35);c.lineTo(-25,38);c.closePath();c.fill();c.fillStyle='#d0b477';for(let i=0;i<24;i++){c.beginPath();c.arc(-19+(i%6)*9,13+Math.floor(i/6)*6,1.5,0,Math.PI*2);c.fill()}}else this.rounded(-31,-13,62,26,5,colour,'#c2c5bc',2);c.restore()}

        drawAssembly(){const c=this.ctx,pieces=this.assemblyPieces();c.save();c.globalAlpha=.18;if(this.images.pistol.complete)c.drawImage(this.images.pistol,this.w*.36,this.h*.24,this.w*.43,this.h*.46);c.restore();for(const[name,p]of Object.entries(pieces)){if(this.drag===name)continue;const r=this.assembly[name]?p.target:p.source;this.drawPart(name,r,this.assembly[name]?'#59625e':'#b57d42')}if(this.drag)this.drawPart(this.drag,{x:this.pointer.x-70,y:this.pointer.y-30,w:140,h:60},'#d49a55')}
        drawPart(name,r,colour){
            const c=this.ctx;c.save();c.shadowColor='rgba(0,0,0,.75)';c.shadowBlur=14;this.drawPartTexture(name,r,1,0);c.shadowBlur=0;
            if(!this.assembly[name]&&this.state==='assembly'){c.strokeStyle='rgba(233,190,125,.78)';c.lineWidth=2;c.setLineDash([6,5]);c.strokeRect(r.x-4,r.y-4,r.w+8,r.h+8);c.setLineDash([])}c.restore();
        }
        drawTighten(){
            const c=this.ctx;if(this.images.pistol.complete)c.drawImage(this.images.pistol,this.w*.35,this.h*.24,this.w*.44,this.h*.48);
            this.screwPoints().forEach((p,i)=>{if(this.screws[i])return;const pulse=.72+Math.sin(this.animTime*4+i)*.18;c.strokeStyle=`rgba(231,184,105,${pulse})`;c.lineWidth=3;c.beginPath();c.arc(p.x,p.y,17,0,Math.PI*2);c.stroke();c.strokeStyle='rgba(255,243,213,.55)';c.lineWidth=1;c.beginPath();c.arc(p.x,p.y,23,0,Math.PI*2);c.stroke()});
            if(this.activeScrew!==null){const p=this.screwPoints()[this.activeScrew];c.save();c.translate(p.x,p.y);c.rotate(Math.sin(this.screwProgress*Math.PI*8)*.11);if(this.images.screwdriver.complete)c.drawImage(this.images.screwdriver,-25,-205,50,205);else{c.fillStyle='#b7bfba';c.fillRect(-3,-145,6,145)}c.restore();c.strokeStyle='rgba(255,210,134,.85)';c.lineWidth=3;c.beginPath();c.arc(p.x,p.y,17,-Math.PI/2,-Math.PI/2+Math.PI*2*this.screwProgress);c.stroke()}
        }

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
                c.save();c.translate(this.pointer.x-8,this.pointer.y-64);c.rotate(.22);c.fillStyle='rgba(226,232,221,.18)';c.strokeStyle='rgba(241,245,237,.72)';c.lineWidth=2;c.beginPath();c.moveTo(-34,-39);c.lineTo(31,-35);c.lineTo(37,35);c.lineTo(-29,39);c.closePath();c.fill();c.stroke();c.fillStyle='#a48750';c.beginPath();c.moveTo(-28,2);c.quadraticCurveTo(2,-8,34,5);c.lineTo(36,33);c.lineTo(-28,37);c.closePath();c.fill();c.fillStyle='#d2b878';for(let i=0;i<30;i++){c.beginPath();c.arc(-22+(i%6)*10,7+Math.floor(i/6)*6,1.4,0,Math.PI*2);c.fill()}c.restore();
                c.fillStyle='#c7a767';for(let i=0;i<18;i++){const fall=(this.animTime*110+i*11)%72;c.beginPath();c.arc(this.pointer.x+(i%4-1.5)*4+Math.sin(i+this.animTime*6)*2,this.pointer.y-22+fall,1.2+(i%3)*.45,0,Math.PI*2);c.fill()}
            }
        }

        render() {
            this.resize();this.background();
            if(this.state==='weapon_load'){this.drawTray(this.scrapTray(),'scrap',3-this.loaded.scrap);this.drawCrucible(this.crucible(),0);this.drawDraggedMaterial()}
            else if(this.state.includes('furnace_')||['weapon_heat','composite_heat','ammo_heat'].includes(this.state))this.drawFurnace();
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
