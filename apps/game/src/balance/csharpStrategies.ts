import { csharpSource } from '@dungeon/scripting';
import { CSHARP_ABYSS_PLANNER } from './csharpDungeonPlanner';
import { cryptCSharp } from './csharpCrypt';

const directions = `static Direction[] dirs=new Direction[]{ East, North, West, South };
static int[] dx=new int[]{ 1,0,-1,0 };
static int[] dy=new int[]{ 0,1,0,-1 };`;

export const CSHARP_COMBAT = `${directions}
static bool Evade() {
    int[] threats=get_incoming_attacks();
    if (threats.Length==0) return false;
    int[] here=get_position();
    foreach(int threat in threats) {
        int[][] cells=get_attack_cells(threat);
        if(cells==null) continue;
        bool exposed=false;
        foreach(int[] cell in cells)if(cell[0]==here[0]&&cell[1]==here[1]) { exposed=true;break; }
        if(!exposed)continue;
        if(cells.Length>2 && can_cast(Skill.Guard)) { cast(Skill.Guard);return true; }
        int possible=-1;
        for(int d=0;d<4;d++) if(can_move(dirs[d])) {
            bool safe=true;int x=here[0]+dx[d],y=here[1]+dy[d];
            foreach(int[] cell in cells) if(cell[0]==x&&cell[1]==y) { safe=false;break; }
            if(safe){move(dirs[d]);return true;}
            possible=d;
        }
        if(possible>=0&&dodge(dirs[possible]))return true;
    }
    return false;
}
static bool Walk(int[] goal) {
    if(goal==null)return false;
    int[] here=get_position();
    for(int d=0;d<4;d++) if((goal[0]-here[0])*dx[d]+(goal[1]-here[1])*dy[d]>0&&can_move(dirs[d])){move(dirs[d]);return true;}
    for(int d=0;d<4;d++) if(can_move(dirs[d])){move(dirs[d]);return true;}
    return false;
}
static int Pick() {
    int target=-1,best=int.MaxValue;
    foreach(int id in get_enemies()){
        int? gap=get_enemy_distance(id);string kind=get_enemy_type(id);
        if(gap==null)continue;
        int rank=gap.Value+(kind=="archer"?-8:kind=="slime_king"?-4:0);
        if(rank<best){target=id;best=rank;}
    }
    return target;
}
static Skill? Spell(int target) {
    Skill[] spells=new Skill[]{Skill.FireBurst,Skill.FrostStrike,Skill.Shock,Skill.ArcaneSlash};
    DamageType[] types=new DamageType[]{DamageType.Fire,DamageType.Ice,DamageType.Lightning,DamageType.Arcane};
    Skill? best=null;double score=2;
    for(int i=0;i<spells.Length;i++){
        double? resistance=get_enemy_resistance(types[i],target);
        if(resistance!=null&&resistance.Value<score&&can_cast(spells[i],target)){score=resistance.Value;best=spells[i];}
    }
    return best;
}
static void Fight(bool magic,bool defense,bool hybrid) {
    int target=-1;
    int max=get_max_health();
    while(get_world_type()==WorldType.Combat&&is_alive()){
        if(Evade())continue;
        if(has_effect(Effect.Poisoned)&&can_use_item(Item.Antidote)){use_item(Item.Antidote);continue;}
        if(get_health()*2<max){
            if(can_use_item(Item.GreaterHealthPotion)){use_item(Item.GreaterHealthPotion);continue;}
            if(defense&&can_cast(Skill.Heal)){cast(Skill.Heal);continue;}
        }
        if(magic&&get_mana()<10&&can_use_item(Item.GreaterManaPotion)){use_item(Item.GreaterManaPotion);continue;}
        int? gap=target<0?null:get_enemy_distance(target);
        if(gap==null||gap>1){target=Pick();if(target>=0)gap=get_enemy_distance(target);}
        if(gap==null){wait(8);continue;}
        if(magic&&(!hybrid||gap>1)){Skill? skill=Spell(target);if(skill!=null){cast(skill.Value,target);continue;}}
        if(gap<=1){if(can_cast(Skill.PowerStrike,target))cast(Skill.PowerStrike,target);else attack(target);continue;}
        if(gap<=3&&can_cast(Skill.Charge,target)){cast(Skill.Charge,target);continue;}
        if(!Walk(get_enemy_position(target)))wait(5);
    }
}`;

export const fightCSharp = (encounter: string, magic = true, defense = true, hybrid = false) =>
  csharpSource(
    `enter_encounter(Encounter.${encounter});\nFight(${magic},${defense},${hybrid});`,
    CSHARP_COMBAT,
  );

export const csharpEndgameProgram = (open: string) =>
  csharpSource(
    `${open};\ndo Fight(true,true,false); while (get_endgame_stage()!=null&&continue_endgame());`,
    CSHARP_COMBAT,
  );
export const csharpEndgameAlly = () =>
  csharpSource(
    'for (int turn=0;turn<600;turn++) { if(join_ally_encounter(1)) Fight(true,true,false); else wait(50); }',
    CSHARP_COMBAT,
  );

const EXPLORER = `${directions}
static long Key(int x,int y)=>((long)x<<32)|(uint)y;
static int Opposite(int d)=>(d+2)%4;
static bool Dangerous(int x,int y,Dictionary<long,List<int>> hazards) {
    long key=Key(x,y);
    if(!hazards.ContainsKey(key))return false;
    foreach(int trap in hazards[key]){
        TrapState? state=get_trap_state(trap);
        if(state==null)continue;
        if(state!=TrapState.Idle)return true;
        long? next=get_trap_next_activation(trap);
        if(next!=null&&next.Value-get_tick()<70)return true;
    }
    return false;
}
static void Recover() {
    if(has_effect(Effect.Poisoned)&&can_use_item(Item.Antidote))use_item(Item.Antidote);
    if(get_health()*2<get_max_health()){
        if(can_use_item(Item.GreaterHealthPotion))use_item(Item.GreaterHealthPotion);
        else if(can_cast(Skill.Heal))cast(Skill.Heal);
    }
}
static void Duel() {
    for(int turn=0;turn<180&&get_enemies().Length>0;turn++){
        Recover();
        int[] enemies=get_enemies();if(enemies.Length==0)break;
        int enemy=enemies[0];int? gap=get_enemy_distance(enemy);Behavior? behavior=get_enemy_behavior(enemy);
        if(behavior==Behavior.Telegraphing){
            bool moved=false;int[] here=get_position();int[][] cells=get_attack_cells(1);
            for(int d=0;d<4;d++)if(can_move(dirs[d])){
                bool safe=true;
                if(cells!=null)foreach(int[] c in cells)if(c[0]==here[0]+dx[d]&&c[1]==here[1]+dy[d]){safe=false;break;}
                if(safe){move(dirs[d]);moved=true;break;}
            }
            if(!moved&&can_cast(Skill.Guard))cast(Skill.Guard);
            continue;
        }
        if(behavior==Behavior.Recovering){
            if(can_cast(Skill.Shock)) { cast(Skill.Shock); continue; }
            if(can_cast(Skill.ArcaneSlash)) { cast(Skill.ArcaneSlash); continue; }
            if(gap<=1&&can_cast(Skill.PowerStrike)) { cast(Skill.PowerStrike); continue; }
            if(gap<=1) { attack();continue; }
        }
        if(gap>1){int[] p=get_enemy_position(enemy);int[] h=get_position();bool moved=false;
            if(p!=null)for(int d=0;d<4;d++)if((p[0]-h[0])*dx[d]+(p[1]-h[1])*dy[d]>0&&can_move(dirs[d])){move(dirs[d]);moved=true;break;}
            if(moved)continue;
        }
        wait(10);
    }
}
static void Explore(int goal) {
    HashSet<long> seen=new HashSet<long>();HashSet<long> mapped=new HashSet<long>();
    HashSet<int> used=new HashSet<int>();HashSet<int> scanned=new HashSet<int>();
    Stack<int> route=new Stack<int>();Dictionary<long,List<int>> hazards=new Dictionary<long,List<int>>();
    bool chest=false;int restarts=0;
    for(int round=0;round<3200&&get_world_type()==WorldType.Dungeon&&is_alive();round++){
        int[] at=get_position();int x=at[0],y=at[1];seen.Add(Key(x,y));
        if(goal==2){foreach(int[] cell in get_visible_tiles())mapped.Add(Key(cell[0],cell[1]));if(mapped.Count>=35){leave_dungeon();return;}}
        foreach(int trap in get_traps())if(!scanned.Contains(trap)){
            int[][] cells=get_trap_cells(trap);
            if(cells!=null){scanned.Add(trap);foreach(int[] cell in cells){long key=Key(cell[0],cell[1]);
                if(!hazards.ContainsKey(key))hazards[key]=new List<int>();hazards[key].Add(trap);}}
        }
        bool changed=false;
        foreach(int obj in get_objects()){
            int[] p=get_object_position(obj);if(p==null||Math.Abs(p[0]-x)+Math.Abs(p[1]-y)>1)continue;
            DungeonObject? kind=get_object_type(obj);
            if(kind==(goal==1?DungeonObject.Entry:DungeonObject.Exit)&&(goal!=1||chest)){if(interact(obj))return;}
            if(used.Contains(obj))continue;
            if(kind==DungeonObject.Trap&&get_trap_state(obj)==TrapState.Idle){if(interact(obj))used.Add(obj);}
            if(kind==DungeonObject.Chest){if(interact(obj)){used.Add(obj);chest=true;changed=true;}}
            if(kind==DungeonObject.Door||kind==DungeonObject.Key||kind==DungeonObject.Plate){if(interact(obj)){used.Add(obj);changed=true;}}
        }
        if(goal==1&&get_enemies().Length>0){Duel();changed=true;}
        if(changed){seen.Clear();route.Clear();continue;}
        if(goal==1||goal==3)Recover();
        int moveDir=-1;bool risk=false;
        for(int d=0;d<4;d++){
            int nx=x+dx[d],ny=y+dy[d];
            if(seen.Contains(Key(nx,ny))||!can_move(dirs[d])||get_tile_type(dirs[d])==Tile.Lava)continue;
            if(Dangerous(nx,ny,hazards)){risk=true;continue;}
            moveDir=d;route.Push(Opposite(d));break;
        }
        if(moveDir<0&&risk&&!Dangerous(x,y,hazards)){wait(20);continue;}
        if(moveDir<0&&route.Count>0){int next=route.Peek();if(Dangerous(x+dx[next],y+dy[next],hazards)){wait(15);continue;}moveDir=route.Pop();}
        if(moveDir>=0&&can_move(dirs[moveDir])){move(dirs[moveDir]);continue;}
        if(++restarts>9)return;
        foreach(int obj in get_objects()){
            int[] p=get_object_position(obj);if(p==null||Math.Abs(p[0]-x)+Math.Abs(p[1]-y)>1)continue;
            DungeonObject? kind=get_object_type(obj);
            if(kind==DungeonObject.Plate||kind==DungeonObject.Mirror||kind==DungeonObject.Rune)interact(obj);
        }
        seen.Clear();route.Clear();wait(30);
    }
}`;

export const exploreCSharp = (site: 'Crypt' | 'Crystal' | 'Maze', size = 5) =>
  site === 'Crypt'
    ? cryptCSharp()
    : csharpSource(
        `${site === 'Maze' ? `create_maze(${size});\n` : ''}enter_dungeon(Dungeon.${site});\nExplore(${site === 'Maze' ? 1 : site === 'Crystal' ? 2 : 0});`,
        EXPLORER,
      );

export const abyssCSharp = (difficulty: string, floors: number) =>
  csharpSource(
    `
Prepare();
enter_abyss("${difficulty}");
for(int floor=0;floor<${floors};floor++){
    new Explorer().run();
    if(get_world_type()==WorldType.Dungeon||!is_alive())break;
    if(floor+1<${floors}){
        for(int i=0;i<30&&get_health()<get_max_health();i++)rest();
        Prepare();
        if(!can_descend()||get_health()*2<=get_max_health()||
            get_item_count(Item.GreaterHealthPotion)+get_item_count(Item.MinorHealthPotion)==0)break;
        descend();
    }
}
if(get_world_type()==WorldType.Dungeon)leave_dungeon();else extract();`,
    `
static void Brew(Recipe recipe,Item item,int cap) {
    for(int i=0;i<10&&get_item_count(item)<cap&&can_craft(recipe);i++) craft(recipe);
}
static void Prepare() {
    Brew(Recipe.GreaterHealthPotion,Item.GreaterHealthPotion,6);
    Brew(Recipe.MinorHealthPotion,Item.MinorHealthPotion,10);
    Brew(Recipe.Antidote,Item.Antidote,4);
}`,
  ) + CSHARP_ABYSS_PLANNER;
