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
            this.partCache = new Map();
            this.loadImages();
            this.bind();
            this.describe();
        }

        loadImages() {
            for (const [name, src] of Object.entries({
                bench: 'assets/workbench.jpg', forge: 'assets/forge-background.png', pistol: 'assets/sns-pistol.png', ammo: 'assets/ammo-45.png',
                screwdriver: 'assets/screwdriver.png', crucible: 'assets/crucible.png', pouch: 'assets/powder-pouch.png',
                scrap: 'assets/scrap-real.png', military: 'assets/military-real.png', powder: 'assets/powder-real.png'
            })) {
                const image = new Image();image.onload=()=>this.partCache?.clear();image.src = src;this.images[name] = image;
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
                weapon_heat: [3, 'Fonte de la ferraille', 'Maintenez la commande de forge jusqu’à obtenir un métal liquide.'],
                weapon_furnace_extract: [4, 'Sortie du creuset', 'Sortez le creuset incandescent et posez-le sur la zone de coulée.'],
                weapon_pour: [5, 'Moulage du canon et du chargeur', 'Prenez le creuset et maintenez-le au-dessus de chaque empreinte.'],
                weapon_cool: [6, 'Refroidissement des pièces', 'Laissez le canon et le chargeur se solidifier.'],
                weapon_extract: [7, 'Démoulage', 'Cliquez sur chaque pièce refroidie pour la sortir du moule.'],
                composite_load: [8, 'Préparation du composite', 'Glissez séparément la poudre et le matériel militaire dans le creuset.'],
                composite_furnace_load: [9, 'Mise au four du composite', 'Glissez le creuset chargé dans la chambre du four.'],
                composite_heat: [10, 'Fusion du composite', 'Maintenez la commande de forge pour homogénéiser le mélange.'],
                composite_furnace_extract: [11, 'Sortie du composite', 'Sortez le creuset et posez-le sur la zone de coulée.'],
                stock_pour: [12, 'Moulage de la carcasse', 'Prenez le creuset et versez le composite dans l’empreinte.'],
                stock_cool: [13, 'Refroidissement de la carcasse', 'Attendez la solidification complète.'],
                stock_extract: [14, 'Démoulage de la carcasse', 'Cliquez sur la pièce refroidie pour la réserver.'],
                assembly: [15, 'Assemblage du SNS Pistol', 'Glissez les véritables composants sur le plan de montage.'],
                tighten: [16, 'Serrage final', 'Cliquez sur les trois vis du modèle pour effectuer le serrage.'],
                ammo_load: [1, 'Préparation du laiton', 'Glissez quatre morceaux de matériel militaire dans le creuset.'],
                ammo_furnace_load: [2, 'Mise au four du laiton', 'Glissez le creuset dans la chambre du four.'],
                ammo_heat: [3, 'Fonte du laiton', 'Maintenez la commande de forge jusqu’à fusion complète.'],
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
            if (this.state === 'ammo_load') return this.loaded.ammoMilitary / 4 * 100;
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
        furnaceChamber(){return this.rect(.36,.38,.30,.27)}
        furnacePad(){return this.rect(.095,.39,.19,.23)}
        furnaceButton(){return this.rect(.42,.74,.18,.075)}
        scrapTray(){return this.rect(.18,.38,.16,.21)}
        powderTray(){return this.rect(.16,.31,.17,.19)}
        militaryTray(){return this.rect(.16,.56,.17,.19)}
        barrelMold(){return this.rect(.46,.31,.35,.14)}
        magazineMold(){return this.rect(.62,.49,.12,.22)}
        stockMold(){return this.rect(.49,.31,.29,.39)}
        caseMolds(){return Array.from({length:6},(_,i)=>this.rect(.37+i*.078,.38,.054,.27))}
        assemblyPieces(){return{barrel:{source:this.rect(.1,.7,.3,.11),target:this.rect(.41,.32,.32,.1)},stock:{source:this.rect(.43,.64,.17,.25),target:this.rect(.412,.398,.15,.255)},magazine:{source:this.rect(.73,.67,.085,.21),target:this.rect(.465,.47,.065,.18)}}}
        screwPoints(){return[{x:this.w*.505,y:this.h*.435},{x:this.w*.489,y:this.h*.603},{x:this.w*.570,y:this.h*.414}]}

        bind() {
            this.down = event => {
                this.pointer={x:event.clientX,y:event.clientY}; this.holding=true;
                if(this.state==='weapon_load'&&this.loaded.scrap<3&&this.inside(this.scrapTray()))this.drag='scrap';
                else if(this.state==='ammo_load'&&this.loaded.ammoMilitary<4&&this.inside(this.militaryTray()))this.drag='military';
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
                    else if(this.state==='ammo_load'&&this.loaded.ammoMilitary>=4){this.change('ammo_furnace_load',300)}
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
            const c=this.ctx,image=this.images[type];
            c.save();c.shadowColor='rgba(0,0,0,.68)';c.shadowBlur=18;this.rounded(r.x,r.y,r.w,r.h,13,'rgba(20,22,20,.97)','#786b58',3);c.shadowBlur=0;
            this.rounded(r.x+9,r.y+9,r.w-18,r.h-18,9,'rgba(4,6,6,.91)','#313733',1);
            if(count>0&&image?.complete){const alpha=Math.max(.32,Math.min(1,count/3));c.globalAlpha=alpha;c.drawImage(image,r.x+r.w*.12,r.y+r.h*.09,r.w*.76,r.h*.70);c.globalAlpha=1}
            const shade=c.createLinearGradient(0,r.y+r.h*.52,0,r.y+r.h);shade.addColorStop(0,'rgba(4,7,7,0)');shade.addColorStop(1,'rgba(4,7,7,.82)');c.fillStyle=shade;c.fillRect(r.x+9,r.y+r.h*.48,r.w-18,r.h*.44);c.restore();
            this.label(type==='scrap'?'FERRAILLE':type==='powder'?'POUDRE À CANON':'MATÉRIEL MILITAIRE',r.x+r.w/2,r.y+r.h-14);
        }

        drawCrucible(r,value=this.heat,mixed=false,flip=false){
            const c=this.ctx,img=this.images.crucible;c.save();c.shadowColor=value>45?'rgba(255,88,24,.65)':'rgba(0,0,0,.72)';c.shadowBlur=value>45?28:18;
            if(flip){c.save();c.translate(r.x+r.w,r.y);c.scale(-1,1);if(img?.complete)c.drawImage(img,0,0,r.w,r.h);c.restore()}else if(img?.complete)c.drawImage(img,r.x,r.y,r.w,r.h);else this.rounded(r.x,r.y,r.w,r.h,10,'#292e2b','#a4aaa5',3);
            c.shadowBlur=0;const bowlX=flip?r.x+r.w*.69:r.x+r.w*.31,bowlY=r.y+r.h*.34,bowlW=r.w*.42,bowlH=r.h*.19;
            if(value>4){const molten=c.createRadialGradient(bowlX,bowlY,2,bowlX,bowlY,bowlW*.55);molten.addColorStop(0,value>70?'#fff3a0':'#ee9d3d');molten.addColorStop(.46,value>70?'#ff8a24':'#a65c28');molten.addColorStop(1,'rgba(75,28,12,.78)');c.fillStyle=molten;c.beginPath();c.ellipse(bowlX,bowlY,bowlW*.5,bowlH*.5,0,0,Math.PI*2);c.fill()}
            else{const material=this.state.startsWith('weapon')?this.images.scrap:this.state.startsWith('ammo')?this.images.military:mixed?this.images.military:null;const amount=this.state==='weapon_load'?this.loaded.scrap:this.state==='ammo_load'?this.loaded.ammoMilitary:mixed?(Number(this.loaded.powder)+Number(this.loaded.military)):0;if(material?.complete&&amount>0){c.save();c.beginPath();c.ellipse(bowlX,bowlY,bowlW*.5,bowlH*.5,0,0,Math.PI*2);c.clip();c.globalAlpha=.9;c.drawImage(material,bowlX-bowlW*.54,bowlY-bowlH*.58,bowlW*1.08,bowlH*1.1);c.restore()}}
            c.restore();
        }

        drawFurnace(){
            const c=this.ctx,chamber=this.furnaceChamber(),pad=this.furnacePad(),button=this.furnaceButton();
            const heating=['weapon_heat','composite_heat','ammo_heat'].includes(this.state);
            const loading=this.state.includes('furnace_load'),extracting=this.state.includes('furnace_extract');
            const mixed=this.state.includes('composite');
            if(this.images.forge?.complete)c.drawImage(this.images.forge,0,0,this.w,this.h);else{c.fillStyle='#120704';c.fillRect(0,0,this.w,this.h)}
            c.fillStyle='rgba(3,2,1,.20)';c.fillRect(0,0,this.w,this.h);
            const ambient=c.createRadialGradient(chamber.x+chamber.w/2,chamber.y+chamber.h*.7,10,chamber.x+chamber.w/2,chamber.y+chamber.h*.58,chamber.w*.82);ambient.addColorStop(0,`rgba(255,197,70,${.22+this.heat/160})`);ambient.addColorStop(.42,`rgba(255,65,12,${.16+this.heat/220})`);ambient.addColorStop(1,'rgba(25,5,1,0)');c.fillStyle=ambient;c.fillRect(chamber.x-chamber.w*.55,chamber.y-chamber.h*.7,chamber.w*2.1,chamber.h*2.2);
            for(let i=0;i<28;i++){const phase=(this.animTime*(24+i%4)*3+i*31)%130,x=chamber.x+(i*47%Math.max(1,chamber.w)),y=chamber.y+chamber.h*.82-phase*.55;c.fillStyle=`rgba(255,${110+i%4*25},28,${.18+(i%3)*.11})`;c.beginPath();c.arc(x,y,1.5+i%3,0,Math.PI*2);c.fill()}
            this.rounded(pad.x-10,pad.y-10,pad.w+20,pad.h+20,12,'rgba(16,14,12,.75)','#7a6c59',2);this.label('ZONE DE MANUTENTION',pad.x+pad.w/2,pad.y+pad.h+27,'center',9,'#c9ad82');
            if(loading&&this.drag!=='crucible')this.drawCrucible(pad,0,mixed);
            if((heating||extracting)&&this.drag!=='crucible')this.drawCrucible({x:chamber.x+chamber.w*.20,y:chamber.y+chamber.h*.34,w:chamber.w*.60,h:chamber.h*.54},heating?this.heat:100,mixed);
            if(this.drag==='crucible')this.drawCrucible({x:this.pointer.x-105,y:this.pointer.y-72,w:210,h:140},extracting?100:0,mixed);
            if(heating){const active=this.holding&&this.inside(button);this.rounded(button.x,button.y,button.w,button.h,9,active?'#a73d21':'rgba(45,21,14,.94)',active?'#ffc17a':'#8e5a40',3);this.label('MAINTENIR · ATTISER LA FORGE',button.x+button.w/2,button.y+button.h/2+4,'center',10,'#ffe0bc');this.label(`${Math.round(this.heat)} %`,button.x+button.w+24,button.y+button.h/2+4,'left',12,'#f1b66f')}
        }

        partLayer(name,width,height,hot=0){
            const hotStep=Math.round(hot*20)/20,key=`${name}:${Math.round(width)}:${Math.round(height)}:${hotStep}`;if(this.partCache.has(key))return this.partCache.get(key);
            const layer=document.createElement('canvas'),c=layer.getContext('2d');layer.width=Math.max(2,Math.round(width*2));layer.height=Math.max(2,Math.round(height*2));
            if(this.images.pistol.complete&&name==='barrel')c.drawImage(this.images.pistol,180,190,875,225,0,0,layer.width,layer.height);
            else if(this.images.pistol.complete&&name==='stock')c.drawImage(this.images.pistol,190,400,760,650,0,0,layer.width,layer.height);
            else{const g=c.createLinearGradient(0,0,layer.width,0);g.addColorStop(0,'#151918');g.addColorStop(.24,'#8a928d');g.addColorStop(.48,'#303633');g.addColorStop(.8,'#111514');g.addColorStop(1,'#050706');c.fillStyle=g;c.beginPath();c.moveTo(layer.width*.19,layer.height*.02);c.lineTo(layer.width*.87,layer.height*.02);c.lineTo(layer.width*.72,layer.height*.98);c.lineTo(layer.width*.07,layer.height*.98);c.closePath();c.fill();c.strokeStyle='#aab0aa';c.lineWidth=3;c.stroke();c.strokeStyle='rgba(220,225,220,.28)';for(let i=1;i<7;i++){c.beginPath();c.moveTo(layer.width*.16,layer.height*i/8);c.lineTo(layer.width*.78,layer.height*i/8);c.stroke()}}
            if(hotStep>0){c.globalCompositeOperation='source-atop';const glow=c.createLinearGradient(0,layer.height,0,0);glow.addColorStop(0,hotStep>.35?'#ff5724':'#896943');glow.addColorStop(.55,hotStep>.35?'#ff8a32':'#b18b56');glow.addColorStop(1,hotStep>.35?'#ffd073':'#76614b');c.globalAlpha=.55+.35*hotStep;c.fillStyle=glow;c.fillRect(0,0,layer.width,layer.height)}
            this.partCache.set(key,layer);return layer;
        }

        drawPartTexture(name,r,alpha=1,hot=0){
            const c=this.ctx,layer=this.partLayer(name,r.w,r.h,hot);c.save();c.globalAlpha=alpha;c.shadowColor=hot>0?'#ff4c1f':'rgba(0,0,0,.7)';c.shadowBlur=hot>0?18*hot:10;c.drawImage(layer,r.x,r.y,r.w,r.h);c.restore();
        }

        drawMold(r,type,fill,cool=this.cool){
            const c=this.ctx,hot=Math.max(0,1-cool/100);const plate=c.createLinearGradient(r.x,r.y,r.x+r.w,r.y+r.h);plate.addColorStop(0,'#747771');plate.addColorStop(.18,'#292e2b');plate.addColorStop(.72,'#141816');plate.addColorStop(1,'#62645e');
            c.save();c.shadowColor='rgba(0,0,0,.7)';c.shadowBlur=20;this.rounded(r.x,r.y,r.w,r.h,13,plate,'#93958e',3);c.shadowBlur=0;this.rounded(r.x+11,r.y+11,r.w-22,r.h-22,9,'#070908','#303632',3);
            for(const [bx,by] of [[r.x+15,r.y+15],[r.x+r.w-15,r.y+15],[r.x+15,r.y+r.h-15],[r.x+r.w-15,r.y+r.h-15]]){c.fillStyle='#8d8c82';c.beginPath();c.arc(bx,by,5,0,Math.PI*2);c.fill();c.strokeStyle='#292b28';c.beginPath();c.moveTo(bx-3,by-3);c.lineTo(bx+3,by+3);c.stroke()}
            const inner={x:r.x+r.w*.08,y:r.y+r.h*.13,w:r.w*.84,h:r.h*.74};
            if(type==='stock'){inner.x=r.x+r.w*.19;inner.y=r.y+r.h*.08;inner.w=r.w*.62;inner.h=r.h*.84}
            if(type==='magazine'){inner.x=r.x+r.w*.23;inner.y=r.y+r.h*.1;inner.w=r.w*.55;inner.h=r.h*.8}
            const cavity=this.partLayer(type,inner.w,inner.h,0);c.save();c.filter='grayscale(1) brightness(.22)';c.globalAlpha=.72;c.drawImage(cavity,inner.x,inner.y,inner.w,inner.h);c.restore();
            if(fill>0){const liquid=this.partLayer(type,inner.w,inner.h,hot);const ratio=Math.max(0,Math.min(1,fill/100)),sourceY=liquid.height*(1-ratio),destY=inner.y+inner.h*(1-ratio);c.save();c.shadowColor=hot>.2?'#ff5724':'rgba(0,0,0,.65)';c.shadowBlur=hot>.2?18:8;c.drawImage(liquid,0,sourceY,liquid.width,liquid.height-sourceY,inner.x,destY,inner.w,inner.h*ratio);c.restore()}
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
            if(this.drag!=='crucible')return;const c=this.ctx;c.save();c.translate(this.pointer.x,this.pointer.y-70);c.rotate(-.22);this.drawCrucible({x:-135,y:-100,w:190,h:127},100,this.state==='stock_pour',true);c.restore();
            const outletX=this.pointer.x-4,outletY=this.pointer.y-30,stream=c.createLinearGradient(outletX-7,0,outletX+8,0);stream.addColorStop(0,'#9f250f');stream.addColorStop(.34,'#ff6a1f');stream.addColorStop(.62,'#fff0a0');stream.addColorStop(1,'#b72e10');
            c.strokeStyle=stream;c.lineWidth=9;c.lineCap='round';c.beginPath();c.moveTo(outletX,outletY);for(let y=8;y<=78;y+=7)c.lineTo(outletX+Math.sin(this.animTime*10+y)*2,outletY+y);c.stroke();c.lineCap='butt';
            c.fillStyle='#ff9a38';for(let i=0;i<11;i++){const phase=(this.animTime*105+i*13)%52;c.beginPath();c.arc(outletX+(i%3-1)*6+Math.sin(this.animTime*7+i)*2,outletY+60+phase,1.8+(i%3),0,Math.PI*2);c.fill()}
            const glow=c.createRadialGradient(outletX,outletY+88,2,outletX,outletY+88,44);glow.addColorStop(0,'rgba(255,180,66,.48)');glow.addColorStop(1,'rgba(255,70,15,0)');c.fillStyle=glow;c.fillRect(outletX-46,outletY+40,92,96);
        }
        drawDraggedMaterial(){if(!['scrap','powder','military'].includes(this.drag))return;const c=this.ctx,img=this.drag==='powder'?this.images.pouch:this.images[this.drag];c.save();c.translate(this.pointer.x,this.pointer.y);c.rotate(this.drag==='powder'?-.18:.08);c.shadowColor='#000';c.shadowBlur=18;if(img?.complete){const size=this.drag==='powder'?105:92;c.drawImage(img,-size/2,-size/2,size,size)}c.restore()}

        drawAssembly(){const c=this.ctx,pieces=this.assemblyPieces();c.save();c.globalAlpha=.18;if(this.images.pistol.complete)c.drawImage(this.images.pistol,this.w*.36,this.h*.24,this.w*.43,this.h*.46);c.restore();for(const[name,p]of Object.entries(pieces)){if(this.drag===name)continue;const r=this.assembly[name]?p.target:p.source;this.drawPart(name,r,this.assembly[name]?'#59625e':'#b57d42')}if(this.drag)this.drawPart(this.drag,{x:this.pointer.x-70,y:this.pointer.y-30,w:140,h:60},'#d49a55')}
        drawPart(name,r,colour){
            const c=this.ctx;c.save();c.shadowColor='rgba(0,0,0,.75)';c.shadowBlur=14;this.drawPartTexture(name,r,1,0);c.shadowBlur=0;
            if(!this.assembly[name]&&this.state==='assembly'){c.strokeStyle='rgba(233,190,125,.78)';c.lineWidth=2;c.setLineDash([6,5]);c.strokeRect(r.x-4,r.y-4,r.w+8,r.h+8);c.setLineDash([])}c.restore();
        }
        drawTighten(){
            const c=this.ctx;if(this.images.pistol.complete)c.drawImage(this.images.pistol,this.w*.35,this.h*.24,this.w*.44,this.h*.48);
            this.screwPoints().forEach((p,i)=>{if(this.screws[i])return;const pulse=.48+Math.sin(this.animTime*4+i)*.15;c.strokeStyle=`rgba(235,190,116,${pulse})`;c.lineWidth=2;c.beginPath();c.arc(p.x,p.y,14,0,Math.PI*2);c.stroke();c.strokeStyle='rgba(255,239,205,.7)';c.lineWidth=2;for(let a=0;a<4;a++){const angle=a*Math.PI/2,cx=Math.cos(angle),sy=Math.sin(angle);c.beginPath();c.moveTo(p.x+cx*17,p.y+sy*17);c.lineTo(p.x+cx*23,p.y+sy*23);c.stroke()}});
            if(this.activeScrew!==null){const p=this.screwPoints()[this.activeScrew];c.save();c.translate(p.x,p.y);c.rotate(Math.sin(this.screwProgress*Math.PI*8)*.085);if(this.images.screwdriver.complete)c.drawImage(this.images.screwdriver,-45,-258,90,258);else{c.fillStyle='#b7bfba';c.fillRect(-4,-180,8,180)}c.restore();c.strokeStyle='rgba(255,205,126,.92)';c.lineWidth=3;c.beginPath();c.arc(p.x,p.y,15,-Math.PI/2,-Math.PI/2+Math.PI*2*this.screwProgress);c.stroke()}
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
                c.save();c.translate(this.pointer.x-20,this.pointer.y-68);c.rotate(.34);c.shadowColor='rgba(0,0,0,.75)';c.shadowBlur=15;if(this.images.pouch?.complete)c.drawImage(this.images.pouch,-58,-62,116,116);c.restore();
                for(let i=0;i<24;i++){const fall=(this.animTime*125+i*9)%82,shade=62+i%4*13;c.fillStyle=`rgba(${shade},${shade},${shade-3},${.55+(i%3)*.13})`;c.beginPath();c.arc(this.pointer.x+(i%5-2)*3+Math.sin(i+this.animTime*7)*2,this.pointer.y-20+fall,1+(i%3)*.5,0,Math.PI*2);c.fill()}
            }
        }

        render() {
            this.resize();this.background();
            if(this.state==='weapon_load'){this.drawTray(this.scrapTray(),'scrap',3-this.loaded.scrap);this.drawCrucible(this.crucible(),0);this.drawDraggedMaterial()}
            else if(this.state.includes('furnace_')||['weapon_heat','composite_heat','ammo_heat'].includes(this.state))this.drawFurnace();
            else if(['weapon_pour','weapon_cool','weapon_extract'].includes(this.state)){this.drawMold(this.barrelMold(),'barrel',this.fill.barrel);this.drawMold(this.magazineMold(),'magazine',this.fill.magazine);if(this.state==='weapon_pour'&&this.drag!=='crucible')this.drawCrucible(this.pourCrucible(),100,false,true);this.drawPourTool()}
            else if(this.state==='composite_load'){this.drawTray(this.powderTray(),'powder',this.loaded.powder?0:2);this.drawTray(this.militaryTray(),'military',this.loaded.military?0:2);this.drawCrucible(this.crucible(),0,true);this.drawDraggedMaterial()}
            else if(['stock_pour','stock_cool','stock_extract'].includes(this.state)){this.drawMold(this.stockMold(),'stock',this.fill.stock);if(this.state==='stock_pour'&&this.drag!=='crucible')this.drawCrucible(this.pourCrucible(),100,true,true);this.drawPourTool()}
            else if(this.state==='assembly')this.drawAssembly();
            else if(this.state==='tighten'||(this.state==='done'&&this.mode==='weapon'))this.drawTighten();
            else if(this.state==='ammo_load'){this.drawTray(this.militaryTray(),'military',4-this.loaded.ammoMilitary);this.drawCrucible(this.crucible(),0);this.drawDraggedMaterial()}
            else if(['ammo_pour','ammo_cool','ammo_extract'].includes(this.state)){this.drawCaseMolds(this.fill.cases,this.state==='ammo_extract');if(this.state==='ammo_pour'&&this.drag!=='crucible')this.drawCrucible(this.pourCrucible(),100,false,true);this.drawPourTool()}
            else if(this.state==='ammo_powder'||this.state==='done')this.drawAmmoPowder();
        }

        destroy(){this.destroyed=true;removeEventListener('pointerdown',this.down);removeEventListener('pointermove',this.move);removeEventListener('pointerup',this.up)}
    }
    window.CraftArmForge=CraftArmForge;
})();
