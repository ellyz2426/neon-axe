import {
  createSystem,
  PanelUI,
  PanelDocument,
  UIKitDocument,
  UIKit,
  eq,
  Entity,
  InputComponent,
  Vector3,
  MeshBasicMaterial,
  BoxGeometry,
  CylinderGeometry,
  SphereGeometry,
  Mesh,
  Group,
  ScreenSpace,
  Follower,
} from '@iwsdk/core';

// --- Save Data ---
interface SaveData {
  highScores: Record<string, number>;
  totalThrows: number;
  totalBullseyes: number;
  totalTargetsHit: number;
  gamesPlayed: number;
  achievements: string[];
  volume: number;
  sensitivity: number;
  showTrails: boolean;
}

function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem('neon-axe-save');
    if (raw) return JSON.parse(raw);
  } catch {}
  return {
    highScores: {},
    totalThrows: 0,
    totalBullseyes: 0,
    totalTargetsHit: 0,
    gamesPlayed: 0,
    achievements: [],
    volume: 0.7,
    sensitivity: 1.0,
    showTrails: true,
  };
}

function saveSave(data: SaveData) {
  localStorage.setItem('neon-axe-save', JSON.stringify(data));
}

// --- Achievement Definitions ---
const ACHIEVEMENTS = [
  { id: 'first_throw', name: 'First Toss', desc: 'Throw your first axe' },
  { id: 'first_bullseye', name: 'Dead Center', desc: 'Hit your first bullseye' },
  { id: 'perfect_round', name: 'Perfect Round', desc: 'Score bullseye on every throw in a round' },
  { id: 'speed_demon', name: 'Speed Demon', desc: 'Hit 10 targets in Speed mode under 30s' },
  { id: 'sharpshooter', name: 'Sharpshooter', desc: 'Hit 5 bullseyes in a row' },
  { id: 'century', name: 'Century Club', desc: 'Score 100+ in a single game' },
  { id: 'marksman', name: 'Marksman', desc: 'Score 200+ in a single game' },
  { id: 'legend', name: 'Legend', desc: 'Score 300+ in a single game' },
  { id: 'ten_games', name: 'Regular', desc: 'Play 10 games' },
  { id: 'fifty_games', name: 'Veteran', desc: 'Play 50 games' },
  { id: 'hundred_throws', name: 'Arm Day', desc: 'Throw 100 axes total' },
  { id: 'five_hundred_throws', name: 'Iron Arm', desc: 'Throw 500 axes total' },
  { id: 'ten_bullseyes', name: 'Eagle Eye', desc: 'Hit 10 bullseyes total' },
  { id: 'fifty_bullseyes', name: 'Bullseye Master', desc: 'Hit 50 bullseyes total' },
  { id: 'no_miss', name: 'No Miss', desc: 'Complete a Classic game without missing' },
  { id: 'triple_double', name: 'Triple Double', desc: 'Hit 3 double-rings in one round' },
  { id: 'moving_bullseye', name: 'Moving Target', desc: 'Hit a bullseye on a moving target' },
  { id: 'long_range', name: 'Long Range', desc: 'Hit a target at maximum distance' },
  { id: 'speed_clear', name: 'Speed Clear', desc: 'Clear all targets in Speed mode' },
  { id: 'zen_master', name: 'Zen Master', desc: 'Play 5 games in Zen mode' },
];

// --- Game Modes ---
type GameMode = 'classic' | 'speed' | 'precision' | 'zen';
type GameState = 'menu' | 'playing' | 'paused' | 'results';

// --- Target Data ---
interface TargetInfo {
  group: Group;
  position: Vector3;
  moving: boolean;
  moveSpeed: number;
  moveRange: number;
  moveOffset: number;
  hit: boolean;
  distance: number;
}

// --- Axe Data ---
interface AxeInfo {
  mesh: Group;
  velocity: Vector3;
  rotationSpeed: number;
  alive: boolean;
  age: number;
}

// --- Level Definitions ---
interface LevelDef {
  name: string;
  targetCount: number;
  distance: number;
  movingCount: number;
  throwsAllowed: number;
}

const LEVELS: LevelDef[] = [
  { name: 'Warm Up', targetCount: 3, distance: 5, movingCount: 0, throwsAllowed: 5 },
  { name: 'Steady Aim', targetCount: 4, distance: 6, movingCount: 0, throwsAllowed: 6 },
  { name: 'Moving Marks', targetCount: 4, distance: 6, movingCount: 2, throwsAllowed: 6 },
  { name: 'Long Range', targetCount: 5, distance: 8, movingCount: 1, throwsAllowed: 7 },
  { name: 'Shifting Walls', targetCount: 5, distance: 7, movingCount: 3, throwsAllowed: 7 },
  { name: 'Gauntlet', targetCount: 6, distance: 8, movingCount: 3, throwsAllowed: 8 },
  { name: 'Precision Test', targetCount: 4, distance: 10, movingCount: 2, throwsAllowed: 5 },
  { name: 'Double Trouble', targetCount: 6, distance: 7, movingCount: 4, throwsAllowed: 8 },
  { name: 'Sniper Alley', targetCount: 5, distance: 12, movingCount: 3, throwsAllowed: 6 },
  { name: 'Final Stand', targetCount: 8, distance: 9, movingCount: 5, throwsAllowed: 10 },
];

export class GameSystem extends createSystem({
  menuPanel: { required: [PanelUI, PanelDocument], where: [eq(PanelUI, 'config', './ui/menu.json')] },
  hudPanel: { required: [PanelUI, PanelDocument], where: [eq(PanelUI, 'config', './ui/hud.json')] },
  resultsPanel: { required: [PanelUI, PanelDocument], where: [eq(PanelUI, 'config', './ui/results.json')] },
  levelPanel: { required: [PanelUI, PanelDocument], where: [eq(PanelUI, 'config', './ui/levelselect.json')] },
  settingsPanel: { required: [PanelUI, PanelDocument], where: [eq(PanelUI, 'config', './ui/settings.json')] },
  pausePanel: { required: [PanelUI, PanelDocument], where: [eq(PanelUI, 'config', './ui/pause.json')] },
  achievePanel: { required: [PanelUI, PanelDocument], where: [eq(PanelUI, 'config', './ui/achievements.json')] },
  tutorialPanel: { required: [PanelUI, PanelDocument], where: [eq(PanelUI, 'config', './ui/tutorial.json')] },
}) {
  private save: SaveData = loadSave();
  private state: GameState = 'menu';
  private mode: GameMode = 'classic';
  private currentLevel = 0;
  private score = 0;
  private throwsLeft = 0;
  private throwsUsed = 0;
  private bullseyesThisGame = 0;
  private consecutiveBullseyes = 0;
  private doublesThisRound = 0;
  private missedAny = false;
  private zenGamesPlayed = 0;
  private speedTimer = 0;
  private speedTimeLimit = 60;
  private speedTargetsHit = 0;

  // Panel entities
  private menuEntity: Entity | null = null;
  private hudEntity: Entity | null = null;
  private resultsEntity: Entity | null = null;
  private levelEntity: Entity | null = null;
  private settingsEntity: Entity | null = null;
  private pauseEntity: Entity | null = null;
  private achieveEntity: Entity | null = null;
  private tutorialEntity: Entity | null = null;

  // Panel docs
  private menuDoc: UIKitDocument | null = null;
  private hudDoc: UIKitDocument | null = null;
  private resultsDoc: UIKitDocument | null = null;
  private levelDoc: UIKitDocument | null = null;
  private settingsDoc: UIKitDocument | null = null;
  private pauseDoc: UIKitDocument | null = null;
  private achieveDoc: UIKitDocument | null = null;
  private tutorialDoc: UIKitDocument | null = null;

  // 3D objects
  private targets: TargetInfo[] = [];
  private axes: AxeInfo[] = [];
  private aimLine: Mesh | null = null;
  private throwPower = 0;
  private isCharging = false;
  private maxPower = 30;
  private crosshair: Group | null = null;

  // Input tracking
  private triggerWasDown = false;
  private keyWasDown = false;

  private getDoc(entity: Entity): UIKitDocument | undefined {
    return PanelDocument.data.document[entity.index] as UIKitDocument | undefined;
  }

  private setText(entity: Entity, id: string, text: string) {
    const doc = this.getDoc(entity);
    (doc?.getElementById(id) as UIKit.Text | undefined)?.setProperties({ text });
  }

  private btn(entity: Entity, id: string, handler: () => void) {
    const doc = this.getDoc(entity);
    (doc?.getElementById(id) as UIKit.Text | undefined)?.addEventListener('click', handler);
  }

  init() {
    this.createPanels();
  }

  private createPanels() {
    const w = this.world;

    // Menu panel -- world space, front and center
    const menuGroup = new Group();
    menuGroup.position.set(0, 1.5, -2);
    w.scene.add(menuGroup);
    this.menuEntity = w.createTransformEntity(menuGroup);
    this.menuEntity.addComponent(PanelUI, { config: './ui/menu.json' });

    // HUD panel -- will get ScreenSpace when showing
    const hudGroup = new Group();
    hudGroup.position.set(0, 1.5, -2);
    w.scene.add(hudGroup);
    this.hudEntity = w.createTransformEntity(hudGroup);
    this.hudEntity.addComponent(PanelUI, { config: './ui/hud.json' });

    // Results panel -- world space
    const resGroup = new Group();
    resGroup.position.set(0, 1.5, -2);
    w.scene.add(resGroup);
    this.resultsEntity = w.createTransformEntity(resGroup);
    this.resultsEntity.addComponent(PanelUI, { config: './ui/results.json' });

    // Level select panel
    const lvlGroup = new Group();
    lvlGroup.position.set(0, 1.5, -2);
    w.scene.add(lvlGroup);
    this.levelEntity = w.createTransformEntity(lvlGroup);
    this.levelEntity.addComponent(PanelUI, { config: './ui/levelselect.json' });

    // Settings panel
    const setGroup = new Group();
    setGroup.position.set(0, 1.5, -2);
    w.scene.add(setGroup);
    this.settingsEntity = w.createTransformEntity(setGroup);
    this.settingsEntity.addComponent(PanelUI, { config: './ui/settings.json' });

    // Pause panel
    const pauseGroup = new Group();
    pauseGroup.position.set(0, 1.5, -2);
    w.scene.add(pauseGroup);
    this.pauseEntity = w.createTransformEntity(pauseGroup);
    this.pauseEntity.addComponent(PanelUI, { config: './ui/pause.json' });

    // Achievements panel
    const achGroup = new Group();
    achGroup.position.set(0, 1.5, -2);
    w.scene.add(achGroup);
    this.achieveEntity = w.createTransformEntity(achGroup);
    this.achieveEntity.addComponent(PanelUI, { config: './ui/achievements.json' });

    // Tutorial panel
    const tutGroup = new Group();
    tutGroup.position.set(0, 1.5, -2);
    w.scene.add(tutGroup);
    this.tutorialEntity = w.createTransformEntity(tutGroup);
    this.tutorialEntity.addComponent(PanelUI, { config: './ui/tutorial.json' });

    // Subscribe to panel qualify events
    this.queries.menuPanel.subscribe('qualify', (e) => {
      this.menuDoc = this.getDoc(e)!;
      this.btn(e, 'btn-classic', () => this.selectMode('classic'));
      this.btn(e, 'btn-speed', () => this.selectMode('speed'));
      this.btn(e, 'btn-precision', () => this.selectMode('precision'));
      this.btn(e, 'btn-zen', () => this.selectMode('zen'));
      this.btn(e, 'btn-settings', () => this.showPanel('settings'));
      this.btn(e, 'btn-achievements', () => this.showPanel('achievements'));
      this.btn(e, 'btn-tutorial', () => this.showPanel('tutorial'));
      this.updateMenuStats();
      this.showPanel('menu');
    });

    this.queries.hudPanel.subscribe('qualify', (e) => {
      this.hudDoc = this.getDoc(e)!;
    });

    this.queries.resultsPanel.subscribe('qualify', (e) => {
      this.resultsDoc = this.getDoc(e)!;
      this.btn(e, 'btn-next', () => this.nextLevel());
      this.btn(e, 'btn-retry', () => this.retryLevel());
      this.btn(e, 'btn-menu', () => this.returnToMenu());
    });

    this.queries.levelPanel.subscribe('qualify', (e) => {
      this.levelDoc = this.getDoc(e)!;
      for (let i = 0; i < LEVELS.length; i++) {
        this.btn(e, `btn-level-${i}`, () => this.startLevel(i));
      }
      this.btn(e, 'btn-back', () => this.showPanel('menu'));
    });

    this.queries.settingsPanel.subscribe('qualify', (e) => {
      this.settingsDoc = this.getDoc(e)!;
      this.btn(e, 'btn-vol-up', () => { this.save.volume = Math.min(1, this.save.volume + 0.1); this.updateSettings(); saveSave(this.save); });
      this.btn(e, 'btn-vol-down', () => { this.save.volume = Math.max(0, this.save.volume - 0.1); this.updateSettings(); saveSave(this.save); });
      this.btn(e, 'btn-sens-up', () => { this.save.sensitivity = Math.min(2, this.save.sensitivity + 0.1); this.updateSettings(); saveSave(this.save); });
      this.btn(e, 'btn-sens-down', () => { this.save.sensitivity = Math.max(0.2, this.save.sensitivity - 0.1); this.updateSettings(); saveSave(this.save); });
      this.btn(e, 'btn-trails', () => { this.save.showTrails = !this.save.showTrails; this.updateSettings(); saveSave(this.save); });
      this.btn(e, 'btn-settings-back', () => this.showPanel('menu'));
      this.updateSettings();
    });

    this.queries.pausePanel.subscribe('qualify', (e) => {
      this.pauseDoc = this.getDoc(e)!;
      this.btn(e, 'btn-resume', () => this.resumeGame());
      this.btn(e, 'btn-pause-menu', () => this.returnToMenu());
    });

    this.queries.achievePanel.subscribe('qualify', (e) => {
      this.achieveDoc = this.getDoc(e)!;
      this.btn(e, 'btn-ach-back', () => this.showPanel('menu'));
      this.updateAchievements();
    });

    this.queries.tutorialPanel.subscribe('qualify', (e) => {
      this.tutorialDoc = this.getDoc(e)!;
      this.btn(e, 'btn-tut-back', () => this.showPanel('menu'));
    });
  }

  private showPanel(panel: string) {
    const allPanels = ['menu', 'hud', 'results', 'level', 'settings', 'pause', 'achievements', 'tutorial'];
    const entities: Record<string, Entity | null> = {
      menu: this.menuEntity,
      hud: this.hudEntity,
      results: this.resultsEntity,
      level: this.levelEntity,
      settings: this.settingsEntity,
      pause: this.pauseEntity,
      achievements: this.achieveEntity,
      tutorial: this.tutorialEntity,
    };

    for (const p of allPanels) {
      const e = entities[p];
      if (!e) continue;
      const obj = e.object3D as Group | undefined;
      if (p === panel) {
        if (obj) obj.visible = true;
        // Remove ScreenSpace for HUD when not in game
        if (p === 'hud' && this.state === 'playing') {
          if (!e.hasComponent(ScreenSpace)) {
            e.addComponent(ScreenSpace, {});
          }
          if (!e.hasComponent(Follower)) {
            e.addComponent(Follower, { target: this.world.player.head });
            const fov = e.getVectorView(Follower, 'offsetPosition');
            fov[0] = 0; fov[1] = 0.12; fov[2] = -0.5;
          }
        }
      } else {
        if (obj) obj.visible = false;
        if (p === 'hud') {
          if (e.hasComponent(ScreenSpace)) e.removeComponent(ScreenSpace);
          if (e.hasComponent(Follower)) e.removeComponent(Follower);
        }
      }
    }
  }

  private hideAllPanels() {
    this.showPanel('__none__');
  }

  private updateMenuStats() {
    if (!this.menuEntity || !this.menuDoc) return;
    const best = this.save.highScores['classic'] || 0;
    this.setText(this.menuEntity, 'txt-best', `Best: ${best}`);
    this.setText(this.menuEntity, 'txt-games', `Games: ${this.save.gamesPlayed}`);
  }

  private updateSettings() {
    if (!this.settingsEntity || !this.settingsDoc) return;
    this.setText(this.settingsEntity, 'txt-vol', `Volume: ${Math.round(this.save.volume * 100)}%`);
    this.setText(this.settingsEntity, 'txt-sens', `Sensitivity: ${this.save.sensitivity.toFixed(1)}x`);
    this.setText(this.settingsEntity, 'txt-trails', `Trails: ${this.save.showTrails ? 'ON' : 'OFF'}`);
  }

  private updateAchievements() {
    if (!this.achieveEntity || !this.achieveDoc) return;
    const unlocked = this.save.achievements.length;
    this.setText(this.achieveEntity, 'txt-ach-count', `${unlocked} / ${ACHIEVEMENTS.length}`);
    for (let i = 0; i < ACHIEVEMENTS.length; i++) {
      const a = ACHIEVEMENTS[i];
      const has = this.save.achievements.includes(a.id);
      this.setText(this.achieveEntity, `ach-name-${i}`, has ? a.name : '???');
      this.setText(this.achieveEntity, `ach-desc-${i}`, has ? a.desc : 'Locked');
    }
  }

  private selectMode(mode: GameMode) {
    this.mode = mode;
    if (mode === 'classic' || mode === 'precision') {
      this.populateLevelSelect();
      this.showPanel('level');
    } else {
      this.startLevel(0);
    }
  }

  private populateLevelSelect() {
    if (!this.levelEntity || !this.levelDoc) return;
    for (let i = 0; i < LEVELS.length; i++) {
      const l = LEVELS[i];
      const best = this.save.highScores[`${this.mode}_${i}`] || 0;
      this.setText(this.levelEntity, `lvl-name-${i}`, l.name);
      this.setText(this.levelEntity, `lvl-best-${i}`, best > 0 ? `Best: ${best}` : '--');
    }
  }

  private startLevel(level: number) {
    this.currentLevel = level;
    this.score = 0;
    this.throwsUsed = 0;
    this.bullseyesThisGame = 0;
    this.consecutiveBullseyes = 0;
    this.doublesThisRound = 0;
    this.missedAny = false;
    this.speedTargetsHit = 0;

    const lvl = LEVELS[Math.min(level, LEVELS.length - 1)];

    if (this.mode === 'speed') {
      this.throwsLeft = 999;
      this.speedTimer = this.speedTimeLimit;
    } else if (this.mode === 'zen') {
      this.throwsLeft = 999;
    } else {
      this.throwsLeft = lvl.throwsAllowed;
    }

    this.clearTargets();
    this.clearAxes();
    this.spawnTargets(lvl);
    this.createCrosshair();

    this.state = 'playing';
    this.showPanel('hud');
    this.updateHUD();
  }

  private spawnTargets(lvl: LevelDef) {
    const w = this.world;
    const count = lvl.targetCount;
    const dist = lvl.distance;

    for (let i = 0; i < count; i++) {
      const group = new Group();

      // Target board -- flat disc with concentric rings
      const boardGeo = new CylinderGeometry(0.5, 0.5, 0.05, 32);
      const boardMat = new MeshBasicMaterial({ color: 0x111122 });
      const board = new Mesh(boardGeo, boardMat);
      board.rotation.x = Math.PI / 2;
      group.add(board);

      // Scoring rings (outer to inner: 10, 20, 30, 50 bullseye)
      const ringColors = [0x2244aa, 0x2266cc, 0x22aaff, 0xff4444];
      const ringRadii = [0.45, 0.33, 0.2, 0.08];
      for (let r = 0; r < ringColors.length; r++) {
        const ringGeo = new CylinderGeometry(ringRadii[r], ringRadii[r], 0.06, 32);
        const ringMat = new MeshBasicMaterial({ color: ringColors[r] });
        const ring = new Mesh(ringGeo, ringMat);
        ring.rotation.x = Math.PI / 2;
        group.add(ring);
      }

      // Position targets spread across the range
      const spreadX = (count > 1) ? ((i / (count - 1)) - 0.5) * 4 : 0;
      const yOffset = 1.2 + Math.random() * 1.2;
      const pos = new Vector3(spreadX, yOffset, -dist);
      group.position.copy(pos);
      w.scene.add(group);

      const isMoving = i < lvl.movingCount;
      this.targets.push({
        group,
        position: pos.clone(),
        moving: isMoving,
        moveSpeed: 0.5 + Math.random() * 1.0,
        moveRange: 0.8 + Math.random() * 0.6,
        moveOffset: Math.random() * Math.PI * 2,
        hit: false,
        distance: dist,
      });
    }
  }

  private clearTargets() {
    for (const t of this.targets) {
      this.world.scene.remove(t.group);
    }
    this.targets = [];
  }

  private clearAxes() {
    for (const a of this.axes) {
      this.world.scene.remove(a.mesh);
    }
    this.axes = [];
  }

  private createCrosshair() {
    if (this.crosshair) {
      this.world.scene.remove(this.crosshair);
    }
    const ch = new Group();

    const lineMat = new MeshBasicMaterial({ color: 0x00ffff });
    const hGeo = new BoxGeometry(0.06, 0.002, 0.002);
    const vGeo = new BoxGeometry(0.002, 0.06, 0.002);
    ch.add(new Mesh(hGeo, lineMat));
    ch.add(new Mesh(vGeo, lineMat));

    // Dot in center
    const dotGeo = new SphereGeometry(0.004, 8, 8);
    const dotMat = new MeshBasicMaterial({ color: 0xff4444 });
    ch.add(new Mesh(dotGeo, dotMat));

    ch.position.set(0, 1.5, -1);
    this.world.scene.add(ch);
    this.crosshair = ch;
  }

  private throwAxe() {
    if (this.throwsLeft <= 0 && this.mode !== 'zen') return;

    const w = this.world;
    const cam = w.camera;

    // Create axe mesh (handle + blade)
    const axeGroup = new Group();

    // Handle
    const handleGeo = new BoxGeometry(0.03, 0.35, 0.03);
    const handleMat = new MeshBasicMaterial({ color: 0x886644 });
    const handle = new Mesh(handleGeo, handleMat);
    handle.position.y = -0.05;
    axeGroup.add(handle);

    // Blade (wedge shape using a cylinder)
    const bladeGeo = new CylinderGeometry(0, 0.12, 0.15, 4);
    const bladeMat = new MeshBasicMaterial({ color: 0x00ffff });
    const blade = new Mesh(bladeGeo, bladeMat);
    blade.rotation.z = Math.PI / 2;
    blade.position.y = 0.15;
    axeGroup.add(blade);

    // Neon edge glow
    const glowGeo = new CylinderGeometry(0, 0.13, 0.16, 4);
    const glowMat = new MeshBasicMaterial({ color: 0x00aaff, transparent: true, opacity: 0.3 });
    const glow = new Mesh(glowGeo, glowMat);
    glow.rotation.z = Math.PI / 2;
    glow.position.y = 0.15;
    axeGroup.add(glow);

    // Start position: in front of camera
    const startPos = new Vector3(0, 0, -0.5);
    startPos.applyQuaternion(cam.quaternion);
    startPos.add(cam.position);
    axeGroup.position.copy(startPos);

    // Velocity: forward direction * power
    const dir = new Vector3(0, 0, -1);
    dir.applyQuaternion(cam.quaternion);

    const power = this.maxPower * this.save.sensitivity;
    const vel = dir.multiplyScalar(power);
    vel.y += 2; // slight upward arc

    w.scene.add(axeGroup);

    this.axes.push({
      mesh: axeGroup,
      velocity: vel,
      rotationSpeed: 12 + Math.random() * 4,
      alive: true,
      age: 0,
    });

    if (this.mode !== 'zen') {
      this.throwsLeft--;
    }
    this.throwsUsed++;
    this.save.totalThrows++;
    this.tryAchievement('first_throw');
    if (this.save.totalThrows >= 100) this.tryAchievement('hundred_throws');
    if (this.save.totalThrows >= 500) this.tryAchievement('five_hundred_throws');

    this.updateHUD();
  }

  private updateHUD() {
    if (!this.hudEntity || !this.hudDoc) return;
    this.setText(this.hudEntity, 'txt-score', `Score: ${this.score}`);
    if (this.mode === 'speed') {
      this.setText(this.hudEntity, 'txt-throws', `Time: ${Math.ceil(this.speedTimer)}s`);
    } else if (this.mode === 'zen') {
      this.setText(this.hudEntity, 'txt-throws', `Throws: ${this.throwsUsed}`);
    } else {
      this.setText(this.hudEntity, 'txt-throws', `Throws: ${this.throwsLeft}`);
    }
    this.setText(this.hudEntity, 'txt-mode', this.mode.toUpperCase());
  }

  private checkCollisions() {
    for (const axe of this.axes) {
      if (!axe.alive) continue;

      for (const target of this.targets) {
        if (target.hit) continue;

        const dist = axe.mesh.position.distanceTo(target.group.position);
        if (dist < 0.55) {
          // Hit! Determine ring
          const localPos = axe.mesh.position.clone().sub(target.group.position);
          const radialDist = Math.sqrt(localPos.x * localPos.x + localPos.y * localPos.y);

          let points = 0;
          let ringName = '';
          if (radialDist < 0.08) {
            points = 50;
            ringName = 'BULLSEYE';
            this.bullseyesThisGame++;
            this.consecutiveBullseyes++;
            this.save.totalBullseyes++;
            this.tryAchievement('first_bullseye');
            if (this.save.totalBullseyes >= 10) this.tryAchievement('ten_bullseyes');
            if (this.save.totalBullseyes >= 50) this.tryAchievement('fifty_bullseyes');
            if (this.consecutiveBullseyes >= 5) this.tryAchievement('sharpshooter');
            if (target.moving) this.tryAchievement('moving_bullseye');
          } else if (radialDist < 0.2) {
            points = 30;
            ringName = 'INNER';
            this.consecutiveBullseyes = 0;
          } else if (radialDist < 0.33) {
            points = 20;
            ringName = 'DOUBLE';
            this.doublesThisRound++;
            if (this.doublesThisRound >= 3) this.tryAchievement('triple_double');
            this.consecutiveBullseyes = 0;
          } else {
            points = 10;
            ringName = 'OUTER';
            this.consecutiveBullseyes = 0;
          }

          if (target.distance >= 12) this.tryAchievement('long_range');

          this.score += points;
          target.hit = true;
          axe.alive = false;
          this.save.totalTargetsHit++;
          this.speedTargetsHit++;

          // Visual feedback: color the target green
          target.group.children.forEach((child) => {
            if ((child as Mesh).material) {
              ((child as Mesh).material as MeshBasicMaterial).color.setHex(0x00ff44);
            }
          });

          // Stick the axe in the target
          axe.mesh.position.copy(target.group.position);
          axe.mesh.position.z += 0.05;
          axe.velocity.set(0, 0, 0);
          axe.rotationSpeed = 0;

          this.updateHUD();
          break;
        }
      }
    }
  }

  private checkRoundEnd() {
    if (this.state !== 'playing') return;

    if (this.mode === 'speed') {
      if (this.speedTimer <= 0) {
        this.endGame();
      }
      // Check if all targets hit -- respawn
      const allHit = this.targets.every(t => t.hit);
      if (allHit) {
        this.tryAchievement('speed_clear');
        this.clearTargets();
        this.clearAxes();
        const lvl = LEVELS[Math.min(this.currentLevel, LEVELS.length - 1)];
        this.spawnTargets(lvl);
      }
      return;
    }

    if (this.mode === 'zen') {
      // Zen never ends, just keep respawning
      const allHit = this.targets.every(t => t.hit);
      if (allHit) {
        this.clearTargets();
        this.clearAxes();
        const lvl = LEVELS[Math.min(this.currentLevel, LEVELS.length - 1)];
        this.spawnTargets(lvl);
      }
      return;
    }

    // Classic/Precision: end when throws run out or all targets hit
    const allHit = this.targets.every(t => t.hit);
    const allAxesSettled = this.axes.every(a => !a.alive || a.age > 3);
    if ((this.throwsLeft <= 0 && allAxesSettled) || allHit) {
      this.endGame();
    }
  }

  private endGame() {
    this.state = 'results';
    this.save.gamesPlayed++;

    // Check missed
    const targetsHitCount = this.targets.filter(t => t.hit).length;
    if (targetsHitCount === this.throwsUsed && this.throwsUsed > 0) {
      // No misses
    }
    if (!this.missedAny && this.throwsUsed > 0 && this.mode === 'classic') {
      this.tryAchievement('no_miss');
    }

    // Perfect round check
    if (this.bullseyesThisGame === this.targets.length && this.targets.length > 0) {
      this.tryAchievement('perfect_round');
    }

    // Score achievements
    if (this.score >= 100) this.tryAchievement('century');
    if (this.score >= 200) this.tryAchievement('marksman');
    if (this.score >= 300) this.tryAchievement('legend');

    // Games achievements
    if (this.save.gamesPlayed >= 10) this.tryAchievement('ten_games');
    if (this.save.gamesPlayed >= 50) this.tryAchievement('fifty_games');

    // Speed achievements
    if (this.mode === 'speed' && this.speedTargetsHit >= 10 && this.speedTimeLimit - this.speedTimer <= 30) {
      this.tryAchievement('speed_demon');
    }

    // Zen tracking
    if (this.mode === 'zen') {
      this.zenGamesPlayed++;
      if (this.zenGamesPlayed >= 5) this.tryAchievement('zen_master');
    }

    // Save high score
    const key = this.mode === 'speed' || this.mode === 'zen' ? this.mode : `${this.mode}_${this.currentLevel}`;
    if (!this.save.highScores[key] || this.score > this.save.highScores[key]) {
      this.save.highScores[key] = this.score;
    }
    saveSave(this.save);

    this.showResults();
  }

  private showResults() {
    if (!this.resultsEntity || !this.resultsDoc) return;
    const key = this.mode === 'speed' || this.mode === 'zen' ? this.mode : `${this.mode}_${this.currentLevel}`;
    const best = this.save.highScores[key] || 0;
    const hitCount = this.targets.filter(t => t.hit).length;

    this.setText(this.resultsEntity, 'txt-res-title', 'ROUND COMPLETE');
    this.setText(this.resultsEntity, 'txt-res-score', `Score: ${this.score}`);
    this.setText(this.resultsEntity, 'txt-res-best', `Best: ${best}`);
    this.setText(this.resultsEntity, 'txt-res-hits', `Targets: ${hitCount}/${this.targets.length}`);
    this.setText(this.resultsEntity, 'txt-res-bullseyes', `Bullseyes: ${this.bullseyesThisGame}`);
    this.setText(this.resultsEntity, 'txt-res-throws', `Throws: ${this.throwsUsed}`);

    // Star rating
    const maxScore = this.targets.length * 50;
    const pct = maxScore > 0 ? this.score / maxScore : 0;
    let stars = '-';
    if (pct >= 0.9) stars = '* * *';
    else if (pct >= 0.6) stars = '* *';
    else if (pct >= 0.3) stars = '*';
    this.setText(this.resultsEntity, 'txt-res-stars', stars);

    if (this.crosshair) {
      this.world.scene.remove(this.crosshair);
      this.crosshair = null;
    }

    this.showPanel('results');
  }

  private nextLevel() {
    if (this.currentLevel < LEVELS.length - 1) {
      this.startLevel(this.currentLevel + 1);
    } else {
      this.returnToMenu();
    }
  }

  private retryLevel() {
    this.startLevel(this.currentLevel);
  }

  private returnToMenu() {
    this.state = 'menu';
    this.clearTargets();
    this.clearAxes();
    if (this.crosshair) {
      this.world.scene.remove(this.crosshair);
      this.crosshair = null;
    }
    this.updateMenuStats();
    this.showPanel('menu');
  }

  private resumeGame() {
    this.state = 'playing';
    this.showPanel('hud');
  }

  private tryAchievement(id: string) {
    if (!this.save.achievements.includes(id)) {
      this.save.achievements.push(id);
      saveSave(this.save);
    }
  }

  update(delta: number, _time: number) {
    if (this.state === 'playing') {
      this.handleInput();
      this.updateAxes(delta);
      this.updateMovingTargets(delta, _time);
      this.checkCollisions();
      this.updateCrosshair();

      if (this.mode === 'speed') {
        this.speedTimer -= delta;
        this.updateHUD();
      }

      this.checkRoundEnd();

      // Pause on Escape
      const input = this.world.input;
      if (this.world.input.keyboard.getKeyDown('Escape')) {
        this.state = 'paused';
        this.showPanel('pause');
      }
    }
  }

  private handleInput() {
    const kb = this.world.input.keyboard;

    // XR trigger
    const rightGp = this.world.input.xr.gamepads.right;
    const triggerDown = rightGp?.getButtonDown(InputComponent.Trigger) ?? false;

    // Keyboard/mouse: Space or left click
    const spaceDown = kb.getKeyDown('Space');
    const clickDown = kb.getKeyDown('Mouse0');

    if (triggerDown || spaceDown || clickDown) {
      this.throwAxe();
    }
  }

  private updateAxes(delta: number) {
    const gravity = -9.8;

    for (const axe of this.axes) {
      if (!axe.alive) {
        axe.age += delta;
        continue;
      }

      axe.age += delta;

      // Apply gravity
      axe.velocity.y += gravity * delta;

      // Move
      axe.mesh.position.x += axe.velocity.x * delta;
      axe.mesh.position.y += axe.velocity.y * delta;
      axe.mesh.position.z += axe.velocity.z * delta;

      // Rotate (tumbling)
      axe.mesh.rotation.x += axe.rotationSpeed * delta;

      // Kill if too far or below floor
      if (axe.mesh.position.y < -1 || axe.mesh.position.z < -20 || axe.age > 5) {
        axe.alive = false;
        this.missedAny = true;
        this.consecutiveBullseyes = 0;
      }
    }

    // Clean up old axes
    const before = this.axes.length;
    this.axes = this.axes.filter(a => a.age < 8);
    for (let i = this.axes.length; i < before; i++) {
      // Already removed from scene by age check
    }
  }

  private updateMovingTargets(delta: number, time: number) {
    for (const t of this.targets) {
      if (!t.moving || t.hit) continue;
      const offset = Math.sin(time * t.moveSpeed + t.moveOffset) * t.moveRange;
      t.group.position.x = t.position.x + offset;
    }
  }

  private updateCrosshair() {
    if (!this.crosshair) return;
    const cam = this.world.camera;
    const dir = new Vector3(0, 0, -1);
    dir.applyQuaternion(cam.quaternion);
    this.crosshair.position.copy(cam.position).add(dir.multiplyScalar(2));
    this.crosshair.quaternion.copy(cam.quaternion);
  }
}
