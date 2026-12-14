import { csharpSource } from '@dungeon/scripting';

/** Busca em grade com memória, retorno pela pilha e resolução dos mecanismos já observados. */
export const cryptCSharp = () =>
  csharpSource(
    'if (enter_dungeon(Dungeon.Crypt)) Explore();',
    `
static readonly Direction[] dirs = new Direction[]{ East, North, South, West };
static readonly int[] offset = new int[]{24,1,-1,-24};
static readonly bool[] known = new bool[576];
static readonly int[] oneAt = new int[576];
static readonly int[] next = new int[250];
static readonly bool[] handled = new bool[250];
static readonly DungeonObject?[] kinds = new DungeonObject?[250];
static readonly int[] runes = new int[4];
static readonly int[] mirrors = new int[4];
static readonly int[] spot = new int[250];
static int mirrorCount, receiver, glyph=1, mirrorMask, mappedObjects;

static int Cell(int[] p) => p[0]*24+p[1];
static int Gap(int a,int b) => Math.Abs(a/24-b/24)+Math.Abs(a%24-b%24);
static bool Valid(int cell,int direction)
    => direction==0 ? cell<552 : direction==3 ? cell>=24 : direction==1 ? cell%24!=23 : cell%24!=0;
static void MapObjects() {
    int[] objects=get_objects();
    if(objects.Length==mappedObjects)return;
    mappedObjects=objects.Length;
    foreach(int id in objects) {
        if(kinds[id]!=null)continue;
        int[] point=get_object_position(id);
        if(point==null)continue;
        int cell=Cell(point);
        DungeonObject? kind=get_object_type(id);
        kinds[id]=kind; spot[id]=cell;
        if(kind==DungeonObject.Rune) {
            int value=(int)get_object_info(id)["glyph"];
            if(value>0&&value<runes.Length)runes[value]=id;
        } else if(kind==DungeonObject.Mirror && mirrorCount<mirrors.Length) mirrors[mirrorCount++]=id;
        else if(kind==DungeonObject.Receiver) receiver=id;
        if(kind==DungeonObject.Key||kind==DungeonObject.Door||kind==DungeonObject.Exit||kind==DungeonObject.Trap) {
            next[id]=oneAt[cell];oneAt[cell]=id;
        }
    }
}
static bool GoNear(int target) {
    int start=Cell(get_position());
    if(Gap(start,target)<=1)return true;
    int[] prev=new int[576], queue=new int[576];
    int head=0, tail=1, goal=-1;
    prev[start]=start+1; queue[0]=start;
    while(head<tail) {
        int cell=queue[head++];
        if(Gap(cell,target)<=1){goal=cell;break;}
        for(int d=0;d<4;d++){
            int n=cell+offset[d];
            if(Valid(cell,d)&&known[n]&&prev[n]==0){prev[n]=cell+1;queue[tail++]=n;}
        }
    }
    if(goal<0)return false;
    int[] path=new int[576]; int count=0;
    for(int n=goal;n!=start;n=prev[n]-1)path[count++]=n;
    int here=start;
    while(count>0){
        int n=path[--count];
        for(int d=0;d<4;d++) if(here+offset[d]==n) {
            if(!can_move(dirs[d]))return false;
            move(dirs[d]); break;
        }
        here=n;
    }
    return true;
}
static bool Mechanism() {
    if(glyph<=3 && runes[1]>0 && runes[2]>0 && runes[3]>0) {
        bool progress=false;
        while(glyph<=3) {
            int id=runes[glyph];
            if(!GoNear(spot[id])||!interact(id))break;
            glyph++; progress=true;
        }
        if(progress)return true;
    }
    if(receiver==0||mirrorCount!=3||(bool)get_object_info(receiver)["lit"])return false;
    while(mirrorMask<8){
        for(int i=0;i<mirrorCount;i++){
            int id=mirrors[i], angle=(int)get_object_info(id)["angle"];
            if(angle!=(mirrorMask>>i&1) && GoNear(spot[id]))interact(id);
        }
        mirrorMask++;
        if((bool)get_object_info(receiver)["lit"])return true;
    }
    return false;
}
static void Explore() {
    bool[] visited=new bool[576];
    int[] trail=new int[576];
    int depth=0;
    for(int turn=0;turn<600 && is_alive();turn++){
        int here=Cell(get_position());
        if(!known[here]){known[here]=true;MapObjects();}
        if(turn%4==0 && get_health()*2<get_max_health()){
            if(can_use_item(Item.GreaterHealthPotion))use_item(Item.GreaterHealthPotion);
            else if(can_cast(Skill.Heal))cast(Skill.Heal);
        }
        bool reset=false;
        for(int d=-1;d<4;d++){
            int cell=d<0?here:here+offset[d];
            if(d>=0&&!Valid(here,d))continue;
            for(int id=oneAt[cell];id!=0;id=next[id]){
                if(handled[id])continue;
                DungeonObject? kind=kinds[id];
                if(kind==DungeonObject.Exit && interact(id))return;
                if(kind==DungeonObject.Key && interact(id)){handled[id]=true;reset=true;}
                if(kind==DungeonObject.Door && get_keys().Length>0 && interact(id)) handled[id]=true;
                if(kind==DungeonObject.Trap && get_trap_state(id)==TrapState.Idle && interact(id))handled[id]=true;
            }
        }
        if(reset){visited=new bool[576];depth=0;}
        visited[here]=true;
        int choice=-1;
        for(int d=0;d<4;d++){
            int n=here+offset[d];
            if(Valid(here,d)&&!visited[n]&&can_move(dirs[d])){choice=d;break;}
        }
        if(choice>=0){move(dirs[choice]);trail[depth++]=3-choice;}
        else if(depth>0){int back=trail[--depth];if(can_move(dirs[back]))move(dirs[back]);}
        else if(Mechanism())visited=new bool[576];
        else break;
    }
    if(get_world_type()==WorldType.Dungeon)leave_dungeon();
}`,
  );
