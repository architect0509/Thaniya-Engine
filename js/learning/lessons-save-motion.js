/* =====================================================================
   lessons-save-motion.js — 레슨 26 · 27 (learning.html이 lessons-plus.js 다음, 본문 스크립트보다 먼저 불러옴)
   · 레슨 26 「저장과 불러오기: PlayerPrefs · 이어하기 · 설정 · JSON 슬롯」 — 엔진 실습장 (2D · 보물 정원)
   · 레슨 27 「3D 모션: 캐릭터 움직이기 · 내 모션 만들기 · 내보내기」 — 엔진 실습장 (3D · 모션 광장)
   lessons-plus.js 의 lpMap · lpObj · lpProj · lpUi · lpA · lpBlank · lpCode · lpHas 와
   learning.html 의 l3o · L3MESH · L3COL · lab3D · l3Base · l3Cam · enObjs · enO · enEv · enEvP · enIs · EN 을 씀 (부를 때는 이미 정의돼 있음)
   ===================================================================== */

/* ===================== 레슨 26 · 저장과 불러오기 (보물 정원) =====================
   주인공 · 동전 5개(TreasureCoin) · 깃발(CheckFlag) · 게임 매니저(SaveGame) · 점수판 UI
   문제 n: 1 동전 수 GetInt/SetInt · 2 위치 SetFloat/HasKey · 3 설정(밤 모드) · 4 기록 지우기 DeleteAll · 5 JSON 슬롯 · 0 = 완성 */
function l26Save(n){
  const B=(k,todo,ans)=>lpBlank(n,k,todo,ans);
  return `using UnityEngine;

// 저장 담당 (게임 매니저): 동전 수 · 마지막 깃발 위치 · 밤 모드 설정을 PlayerPrefs에 남기고,
// 플레이를 시작할 때 다시 불러와 「이어하기」를 만든다.
// PlayerPrefs = 게임을 껐다 켜도 남는 작은 저장 공간 (이름 → 값). 이 엔진에서는 브라우저에 프로젝트별로 남는다.
public class SaveGame : MonoBehaviour
{
    public int coins = 0;        // 모은 동전 수
    public float spotX = 2f;     // 마지막으로 닿은 깃발 위치
    public float spotY = 6f;
    public bool night = false;   // 설정: 밤 모드

    void Start()
    {
        Load();
        ShowCoins();
    }

    void Update()
    {
        if (Input.GetKeyDown(KeyCode.N))
            ToggleNight();
        if (Input.GetKeyDown(KeyCode.R))
            ResetSave();
        if (Input.GetKeyDown(KeyCode.K))
            SaveJson();
        if (Input.GetKeyDown(KeyCode.L))
            LoadJson();
    }

    // 동전을 주울 때마다 (TreasureCoin 이 부름)
    public void AddCoin()
    {
        coins++;
        ShowCoins();
        Save();
    }

    // 깃발에 닿을 때 (CheckFlag 가 부름)
    public void SaveSpot(Vector2 p)
    {
        spotX = p.x;
        spotY = p.y;
        Save();
        Message.Show("깃발에 기록했어요", 1.5f);
        Debug.Log("깃발에 기록");
    }

    void ToggleNight()
    {
        night = !night;
        Lighting.enabled = night;
        Debug.Log(night ? "밤 모드 켬" : "밤 모드 끔");
        Save();
    }

    // ---------- 저장 ----------
    void Save()
    {
${B(1,`        // TODO ① 동전 수를 "coins" 라는 이름으로 저장
`,`        PlayerPrefs.SetInt("coins", coins);
`)}${B(2,`        // TODO ② 깃발 위치를 "spotX" · "spotY" 로 저장 (소수 → SetFloat)
`,`        PlayerPrefs.SetFloat("spotX", spotX);
        PlayerPrefs.SetFloat("spotY", spotY);
`)}${B(3,`        // TODO ③ 밤 모드(bool)를 "night" 에 1 또는 0 으로 저장
`,`        PlayerPrefs.SetInt("night", night ? 1 : 0);
`)}        PlayerPrefs.Save();
        Debug.Log("저장했어요");
    }

    // ---------- 불러오기 ----------
    void Load()
    {
${B(1,`        // TODO ① "coins" 를 읽어 coins 에 넣기 (없으면 0) · 1개 이상이면 「이어하기: 동전 N」
`,`        coins = PlayerPrefs.GetInt("coins", 0);
        if (coins > 0)
            Debug.Log("이어하기: 동전 " + coins);
`)}${B(2,`        // TODO ② "spotX" 가 저장돼 있으면(HasKey) 위치를 읽어 주인공을 그 자리로 · 「이어하기: 저장한 자리에서 시작」
`,`        if (PlayerPrefs.HasKey("spotX"))
        {
            spotX = PlayerPrefs.GetFloat("spotX");
            spotY = PlayerPrefs.GetFloat("spotY");
            Hero.main.position = new Vector2(spotX, spotY);
            Debug.Log("이어하기: 저장한 자리에서 시작");
        }
`)}${B(3,`        // TODO ③ "night" 가 1 이면 밤 모드로 시작 · 「설정을 불러왔어요」
`,`        night = PlayerPrefs.GetInt("night", 0) == 1;
        Lighting.enabled = night;
        Debug.Log("설정을 불러왔어요: " + (night ? "밤" : "낮"));
`)}    }

    // ---------- 기록 지우기 (R) ----------
    void ResetSave()
    {
${B(4,`        // TODO ④ 저장한 것을 모두 지우고 「기록을 지웠어요」 · 게임을 처음부터 (SceneManager.RestartGame)
`,`        PlayerPrefs.DeleteAll();
        Debug.Log("기록을 지웠어요");
        SceneManager.RestartGame();
`)}    }

    // ---------- 저장 슬롯: 변수 여러 개를 JSON 한 줄로 (K 저장 · L 불러오기) ----------
    void SaveJson()
    {
${B(5,`        // TODO ⑤ 이 스크립트의 public 변수들을 JSON 글자로 바꿔 "slot1" 에 저장 · 「슬롯에 저장: …」
`,`        string json = JsonUtility.ToJson(this);
        PlayerPrefs.SetString("slot1", json);
        Debug.Log("슬롯에 저장: " + json);
`)}    }

    void LoadJson()
    {
${B(5,`        // TODO ⑤ "slot1" 이 있으면 JSON 을 이 스크립트에 덮어쓰고, 주인공 위치 · 점수판을 다시 맞추기 · 「슬롯을 불러왔어요」
`,`        if (!PlayerPrefs.HasKey("slot1"))
        {
            Debug.Log("빈 슬롯");
            return;
        }
        JsonUtility.FromJsonOverwrite(PlayerPrefs.GetString("slot1"), this);
        Hero.main.position = new Vector2(spotX, spotY);
        Lighting.enabled = night;
        ShowCoins();
        Debug.Log("슬롯을 불러왔어요");
`)}    }

    void ShowCoins()
    {
        UIScreen.SetText("점수판", "동전", "동전 " + coins);
    }
}
`;
}
const L26_COIN=`using UnityEngine;

// 동전: 주인공이 닿으면 게임 매니저의 SaveGame.AddCoin() 을 부르고 사라진다
public class TreasureCoin : MonoBehaviour
{
    void OnTriggerEnter2D(Collider2D other)
    {
        if (!other.CompareTag("Player"))
            return;
        GameObject.Find("게임 매니저").GetComponent<SaveGame>().AddCoin();
        gameObject.SetActive(false);
    }
}
`;
const L26_FLAG=`using UnityEngine;

// 깃발(체크포인트): 주인공이 닿으면 지금 깃발 자리를 저장한다
public class CheckFlag : MonoBehaviour
{
    void OnTriggerEnter2D(Collider2D other)
    {
        if (!other.CompareTag("Player"))
            return;
        GameObject.Find("게임 매니저").GetComponent<SaveGame>().SaveSpot(transform.position);
    }
}
`;
function labSave(n){
  const W=16,H=10;
  const m=lpMap('garden','보물 정원',W,H,'#163a24',(x,y)=>{
    if(x===0||x===W-1||y===0||y===H-1)return['base_grass:0',0,'base_stone_wall:0',1];
    if(x===8&&y>=2&&y<=6)return['base_grass:1',0,'base_brick_wall:0',1];
    if(y===6&&x>=2&&x<=13)return['base_dirt:'+(x%2)];
    if((x===4||x===12)&&(y===3||y===8))return[lpGrass(x,y),'base_tall_grass:0'];
    return[lpGrass(x,y)];
  });
  m.dark={on:false,color:'#0a0d1e',level:.72};
  m.objs=[
    lpObj('hero','spawn','주인공',2,6,{start:true}),
    lpObj('cam','empty','카메라',8,5,{camera:{start:true,size:5.2,clamp:true,smooth:true,smoothTime:.25}},{parent:'hero'}),
    lpObj('gm','empty','게임 매니저',1,1,{},{scripts:[{id:'sgs',sid:'sc_save',vals:{}}]}),
    lpObj('flag','empty','깃발',11,6,{sprite:'ex_flag',box:{trigger:true,w:.8,h:1,ox:0,oy:0}},{scripts:[{id:'cfs',sid:'sc_flag',vals:{}}]}),
    lpObj('t1','empty','나무',5,2,{sprite:'base_tree'}),lpObj('t2','empty','나무 2',13,8,{sprite:'base_tree'})
  ];
  [[4,6],[6,4],[10,3],[12,6],[14,4]].forEach(([x,y],i)=>m.objs.push(lpObj('cn'+i,'empty','동전'+(i?' '+(i+1):''),x,y,{sprite:'ex_coin',box:{trigger:true,w:.7,h:.7,ox:0,oy:0}},{scripts:[{id:'cns'+i,sid:'sc_coin',vals:{}}]})));
  m.uiGroups=[{id:'ug_sc',name:'점수판'}];
  m.ui=[lpUi('u_bg','panel','배경','ug_sc','tl',10,8,250,56,{bg:'#0b1f14',alpha:.82,radius:10,border:'#f6cd2a',bw:2,sprite:''}),
    lpUi('u_c','text','동전','ug_sc','tl',20,10,220,26,{text:'동전 0',color:'#ffe08a',size:16,align:'left',valign:'mid',shadow:true,bold:true}),
    lpUi('u_k','text','안내','ug_sc','tl',20,34,230,22,{text:'N 밤 모드 · R 지우기 · K/L 슬롯',color:'#bfe9cf',size:11,align:'left',valign:'mid',shadow:true,bold:false})];
  const scripts=[{id:'sc_save',name:'SaveGame',code:l26Save(n||6)},{id:'sc_coin',name:'TreasureCoin',code:L26_COIN},{id:'sc_flag',name:'CheckFlag',code:L26_FLAG}];
  return lpProj('보물 정원 실습',[m],{scripts,assets:lpA('ex_coin','ex_flag')});
}
const L26_HOW='<br><br><b>스크립트 여는 법</b>: 계층 구조에서 <b>게임 매니저</b>를 고르고 인스펙터의 SaveGame 칸에서 <b>스크립트 편집</b>(또는 프로젝트 창의 SaveGame 더블클릭). <b>TODO</b> 자리를 채우고 Ctrl+S로 저장해요.<br><b>저장 데이터 지우기</b>: ▶ 플레이 옆 ▾ 메뉴 › 「저장 데이터 지우기 (PlayerPrefs)」.';
const L26={no:26,title:'저장과 불러오기: PlayerPrefs · 이어하기 · 설정 · JSON 슬롯',clear:'통과했어요. 레슨 26 완료! 숫자(GetInt/SetInt) · 소수(GetFloat/SetFloat) · 켜고 끄는 설정(bool → 1/0)을 PlayerPrefs에 남기고, HasKey로 저장이 있는지 확인해 이어하기를 만들고, DeleteAll로 새로 시작하고, JsonUtility로 여러 값을 한 슬롯에 담았어요. 유니티에서도 똑같은 코드가 그대로 돌아가요.',
 lead:'게임을 껐다 켜도 모은 동전 · 마지막 자리 · 설정이 남아 있어야 「이어하기」가 돼요. 보물 정원에서 PlayerPrefs로 값을 저장하고 불러오는 법을 하나씩 익히고, 마지막에는 JSON 저장 슬롯까지 만들어요.'};
const l26Code=()=>lpCode('SaveGame');
const l26Has=re=>re.test(l26Code());
const L26P=[
{id:'sv-int',task:true,en:{proj:()=>labSave(1),sel:'gm'},title:'동전 수 기억하기 (GetInt · SetInt)',
 desc:'<b>PlayerPrefs</b>는 「이름 → 값」으로 저장하는 작은 공간이에요. 게임을 껐다 켜도 남아요(이 엔진에서는 브라우저에 프로젝트별로 남아요).<pre>PlayerPrefs.SetInt("coins", coins);       // 쓰기\ncoins = PlayerPrefs.GetInt("coins", 0);  // 읽기 (없으면 0)</pre>저장은 동전을 주울 때마다 부르는 <code>Save()</code>에, 불러오기는 시작할 때 부르는 <code>Load()</code>에 넣어요. 읽을 때 두 번째 값(<code>0</code>)은 아직 저장한 적이 없을 때 쓰는 기본값이에요.'+L26_HOW,
 goal:'TODO ①을 채우고, 동전을 주운 뒤 플레이를 멈췄다가 다시 시작해서 동전 수가 남아 있는지 확인하세요.',
 checks:[
  {t:'Save(): <code>PlayerPrefs.SetInt("coins", coins);</code>',ok:()=>l26Has(/PlayerPrefs\s*\.\s*SetInt\s*\(\s*"coins"\s*,\s*coins\s*\)/)},
  {t:'Load(): <code>coins = PlayerPrefs.GetInt("coins", 0);</code> · 1개 이상이면 <code>Debug.Log("이어하기: 동전 " + coins);</code>',ok:()=>l26Has(/coins\s*=\s*PlayerPrefs\s*\.\s*GetInt\s*\(\s*"coins"/)},
  {t:'<b>▶ 플레이</b> → 방향키로 걸어가 동전 줍기 (콘솔 「저장했어요」)',ok:()=>enEv('log:info:저장했어요')},
  {t:'<b>■ 정지</b> 후 다시 <b>▶ 플레이</b> → 점수판에 동전 수가 남아 있고 콘솔에 「이어하기: 동전 N」',ok:()=>enEvP(/^en:log:info:이어하기: 동전 [1-9]/)}],
 hint:'void Save() 안 TODO ①:\nPlayerPrefs.SetInt("coins", coins);\n\nvoid Load() 안 TODO ①:\ncoins = PlayerPrefs.GetInt("coins", 0);\nif (coins > 0)\n    Debug.Log("이어하기: 동전 " + coins);\n\n저장할 때와 읽을 때 이름("coins")이 한 글자라도 다르면 다른 칸이 돼요.'},
{id:'sv-pos',task:true,en:{proj:()=>labSave(2),sel:'gm'},title:'깃발에서 이어하기 (SetFloat · HasKey)',
 desc:'위치처럼 소수가 있는 값은 <code>SetFloat</code> · <code>GetFloat</code>로 저장해요. Vector2는 통째로 저장할 수 없어서 x · y를 따로 저장해요.<br><br>처음 하는 사람은 아직 깃발에 닿은 적이 없어요. 그럴 때 위치를 불러오면 0, 0(벽 속!)으로 가 버려요. 그래서 <code>PlayerPrefs.HasKey("spotX")</code>로 <b>저장한 적이 있을 때만</b> 불러와요.<pre>if (PlayerPrefs.HasKey("spotX"))\n{\n    spotX = PlayerPrefs.GetFloat("spotX");\n    …\n    Hero.main.position = new Vector2(spotX, spotY);\n}</pre>'+L26_HOW,
 goal:'TODO ②를 채우고, 오른쪽 깃발에 닿은 뒤 다시 플레이하면 깃발 자리에서 시작하게 하세요.',
 checks:[
  {t:'Save(): <code>PlayerPrefs.SetFloat("spotX", spotX);</code> · <code>"spotY"</code>도',ok:()=>l26Has(/SetFloat\s*\(\s*"spotX"\s*,\s*spotX\s*\)/)&&l26Has(/SetFloat\s*\(\s*"spotY"\s*,\s*spotY\s*\)/)},
  {t:'Load(): <code>if (PlayerPrefs.HasKey("spotX"))</code> 안에서 GetFloat로 읽고 <code>Hero.main.position = new Vector2(spotX, spotY);</code>',ok:()=>l26Has(/HasKey\s*\(\s*"spotX"\s*\)/)&&l26Has(/GetFloat\s*\(\s*"spotX"/)&&l26Has(/Hero\s*\.\s*main\s*\.\s*position\s*=/)},
  {t:'<b>▶ 플레이</b> → 벽을 돌아 <b>깃발</b>에 닿기 (「깃발에 기록」)',ok:()=>enEv('log:info:깃발에 기록')},
  {t:'다시 <b>▶ 플레이</b> → 깃발 자리에서 시작 (「이어하기: 저장한 자리에서 시작」)',ok:()=>enEv('log:info:이어하기: 저장한 자리에서 시작')}],
 hint:'void Save() 안 TODO ②:\nPlayerPrefs.SetFloat("spotX", spotX);\nPlayerPrefs.SetFloat("spotY", spotY);\n\nvoid Load() 안 TODO ②:\nif (PlayerPrefs.HasKey("spotX"))\n{\n    spotX = PlayerPrefs.GetFloat("spotX");\n    spotY = PlayerPrefs.GetFloat("spotY");\n    Hero.main.position = new Vector2(spotX, spotY);\n    Debug.Log("이어하기: 저장한 자리에서 시작");\n}'},
{id:'sv-set',task:true,en:{proj:()=>labSave(3),sel:'gm'},title:'설정 저장하기 (bool → 1 · 0)',
 desc:'소리 켜기 · 밤 모드 같은 <b>설정</b>도 저장해 두면 다음에 켰을 때 그대로예요. PlayerPrefs에는 bool을 저장하는 함수가 없어서 <b>켜짐 = 1 · 꺼짐 = 0</b>으로 바꿔 SetInt로 저장해요.<pre>PlayerPrefs.SetInt("night", night ? 1 : 0);   // 조건 ? 참일 때 : 거짓일 때\nnight = PlayerPrefs.GetInt("night", 0) == 1;</pre>플레이 중 <b>N</b> 키를 누르면 <code>ToggleNight()</code>가 밤 모드를 켜고 끄며 <code>Save()</code>를 불러요.'+L26_HOW,
 goal:'TODO ③을 채우고, N으로 밤 모드를 켠 뒤 다시 플레이하면 밤으로 시작하게 하세요.',
 checks:[
  {t:'Save(): <code>PlayerPrefs.SetInt("night", night ? 1 : 0);</code>',ok:()=>l26Has(/SetInt\s*\(\s*"night"\s*,\s*night\s*\?\s*1\s*:\s*0\s*\)/)},
  {t:'Load(): <code>night = PlayerPrefs.GetInt("night", 0) == 1;</code> · <code>Lighting.enabled = night;</code>',ok:()=>l26Has(/GetInt\s*\(\s*"night"[^)]*\)\s*==\s*1/)&&(l26Code().match(/Lighting\s*\.\s*enabled\s*=\s*night/g)||[]).length>=2},
  {t:'<b>▶ 플레이</b> → 게임 화면을 누르고 <b>N</b> (「밤 모드 켬」)',ok:()=>enEv('log:info:밤 모드 켬')},
  {t:'다시 <b>▶ 플레이</b> → 밤으로 시작 (「설정을 불러왔어요: 밤」)',ok:()=>enEv('log:info:설정을 불러왔어요: 밤')}],
 hint:'void Save() 안 TODO ③:\nPlayerPrefs.SetInt("night", night ? 1 : 0);\n\nvoid Load() 안 TODO ③:\nnight = PlayerPrefs.GetInt("night", 0) == 1;\nLighting.enabled = night;\nDebug.Log("설정을 불러왔어요: " + (night ? "밤" : "낮"));'},
{id:'sv-del',task:true,en:{proj:()=>labSave(4),sel:'gm'},title:'새로 시작하기 (DeleteAll · DeleteKey)',
 desc:'「새 게임」 단추는 저장을 지우고 처음부터 시작해요. <code>PlayerPrefs.DeleteAll()</code>은 이 게임의 저장을 <b>모두</b> 지우고, <code>PlayerPrefs.DeleteKey("coins")</code>는 그 하나만 지워요.<br><br>지운 다음 <code>SceneManager.RestartGame()</code>으로 처음부터 다시 시작하면, Load()가 아무것도 찾지 못해 동전 0 · 처음 자리 · 낮으로 시작해요. 플레이 중 <b>R</b> 키가 <code>ResetSave()</code>를 불러요.'+L26_HOW,
 goal:'TODO ④를 채우고, R을 눌러 저장을 지운 뒤 처음 상태로 시작하는지 확인하세요.',
 checks:[
  {t:'ResetSave(): <code>PlayerPrefs.DeleteAll();</code> · <code>Debug.Log("기록을 지웠어요");</code>',ok:()=>l26Has(/PlayerPrefs\s*\.\s*DeleteAll\s*\(\s*\)/)},
  {t:'<code>SceneManager.RestartGame();</code>',ok:()=>l26Has(/SceneManager\s*\.\s*RestartGame\s*\(\s*\)/)},
  {t:'<b>▶ 플레이</b> → 동전을 줍거나 N을 누른 뒤 <b>R</b> → 동전 0 · 처음 자리로 (「기록을 지웠어요」)',ok:()=>enEv('log:info:기록을 지웠어요')}],
 hint:'void ResetSave() 안 TODO ④:\nPlayerPrefs.DeleteAll();\nDebug.Log("기록을 지웠어요");\nSceneManager.RestartGame();\n\n하나만 지우려면: PlayerPrefs.DeleteKey("night");\n엔진 메뉴로 지우려면: ▶ 플레이 옆 ▾ › 저장 데이터 지우기.'},
{id:'sv-json',task:true,en:{proj:()=>labSave(5),sel:'gm'},title:'저장 슬롯: JSON으로 한 번에 (JsonUtility)',
 desc:'값이 많아지면 하나씩 SetInt · SetFloat 하기 번거로워요. <code>JsonUtility.ToJson(this)</code>는 이 스크립트의 public 변수들을 <b>JSON 글자 한 줄</b>로 바꿔요. 그 글자를 <code>SetString</code>으로 저장하면 「저장 슬롯」이 돼요.<pre>string json = JsonUtility.ToJson(this);\n// {"coins":3,"spotX":11,"spotY":6,"night":false}\nPlayerPrefs.SetString("slot1", json);\n\nJsonUtility.FromJsonOverwrite(PlayerPrefs.GetString("slot1"), this);</pre><code>FromJsonOverwrite</code>는 JSON에 있는 값으로 이 스크립트의 변수를 덮어써요. 플레이 중 <b>K</b> = 슬롯에 저장, <b>L</b> = 슬롯 불러오기.'+L26_HOW,
 goal:'TODO ⑤를 채우고, K로 저장한 뒤 조금 걸어가 동전을 줍고 L로 저장했던 순간으로 되돌려 보세요.',
 checks:[
  {t:'SaveJson(): <code>string json = JsonUtility.ToJson(this);</code> · <code>PlayerPrefs.SetString("slot1", json);</code>',ok:()=>l26Has(/JsonUtility\s*\.\s*ToJson\s*\(\s*this\s*\)/)&&l26Has(/SetString\s*\(\s*"slot1"/)},
  {t:'LoadJson(): <code>JsonUtility.FromJsonOverwrite(PlayerPrefs.GetString("slot1"), this);</code>',ok:()=>l26Has(/FromJsonOverwrite\s*\(\s*PlayerPrefs\s*\.\s*GetString\s*\(\s*"slot1"\s*\)\s*,\s*this\s*\)/)},
  {t:'<b>▶ 플레이</b> → <b>K</b> (콘솔 「슬롯에 저장: {…}」)',ok:()=>enEvP(/^en:log:info:슬롯에 저장/)},
  {t:'걸어가 동전을 주운 뒤 <b>L</b> → 저장했던 자리 · 동전 수로 (「슬롯을 불러왔어요」)',ok:()=>enEv('log:info:슬롯을 불러왔어요')}],
 hint:'void SaveJson() 안:\nstring json = JsonUtility.ToJson(this);\nPlayerPrefs.SetString("slot1", json);\nDebug.Log("슬롯에 저장: " + json);\n\nvoid LoadJson() 안:\nif (!PlayerPrefs.HasKey("slot1"))\n{\n    Debug.Log("빈 슬롯");\n    return;\n}\nJsonUtility.FromJsonOverwrite(PlayerPrefs.GetString("slot1"), this);\nHero.main.position = new Vector2(spotX, spotY);\nLighting.enabled = night;\nShowCoins();\nDebug.Log("슬롯을 불러왔어요");\n\n"slot2" · "slot3" 처럼 이름만 바꾸면 슬롯을 여러 개 만들 수 있어요.'}
];

/* ===================== 레슨 27 · 3D 모션 (모션 광장) =====================
   3D 캐릭터(사람형: 몸통 · 머리 · 팔 · 다리 부위) + 3D 모션(Motion3D) 컴포넌트 · 모션 창 · CharacterMotion 스크립트 · 내보내기
   문제 n: 1 캐릭터 만들고 모션 고르기 · 2 빠르기 · 세기 · 3 내 모션 만들기(키) · 4 스크립트로 바꾸기 · 5 내보내기 */
const L27_BANZAI={id:'mo_banzai',name:'만세',len:1.2,loop:false,smooth:true,tracks:{
  armL:[{t:0,dx:0,dy:0,dz:0,rx:0,ry:0,rz:0},{t:.35,dx:0,dy:0,dz:0,rx:0,ry:0,rz:-165},{t:.85,dx:0,dy:0,dz:0,rx:0,ry:0,rz:-165},{t:1.2,dx:0,dy:0,dz:0,rx:0,ry:0,rz:0}],
  armR:[{t:0,dx:0,dy:0,dz:0,rx:0,ry:0,rz:0},{t:.35,dx:0,dy:0,dz:0,rx:0,ry:0,rz:165},{t:.85,dx:0,dy:0,dz:0,rx:0,ry:0,rz:165},{t:1.2,dx:0,dy:0,dz:0,rx:0,ry:0,rz:0}],
  root:[{t:0,dx:0,dy:0,dz:0,rx:0,ry:0,rz:0},{t:.35,dx:0,dy:.25,dz:0,rx:0,ry:0,rz:0},{t:.6,dx:0,dy:0,dz:0,rx:0,ry:0,rz:0},{t:1.2,dx:0,dy:0,dz:0,rx:0,ry:0,rz:0}]}};
function l27Human(id,name,x,z,mo,more){
  const M=(s,c)=>L3MESH(s,c,{gloss:.25});
  return[
    l3o(id,name,x,0,z,{motion3:Object.assign({clip:'idle',speed:1,amount:1,auto:true,fade:.2},mo||{}),col3:{trigger:false,auto:false,w:.8,h:1.9,d:.5,cx:0,cy:.95,cz:0}},more),
    l3o(id+'_b','몸통',x,1.05,z,{mesh:M('cube','#4aa3ff'),sx:.62,sy:.72,sz:.36,part:'body'},{parent:id}),
    l3o(id+'_h','머리',x,1.68,z,{mesh:M('sphere','#ffd7b0'),sx:.48,sy:.48,sz:.48,part:'head'},{parent:id+'_b'}),
    l3o(id+'_al','왼팔',x-.43,1.07,z,{mesh:M('cube','#4aa3ff'),sx:.18,sy:.62,sz:.18,part:'armL'},{parent:id+'_b'}),
    l3o(id+'_ar','오른팔',x+.43,1.07,z,{mesh:M('cube','#4aa3ff'),sx:.18,sy:.62,sz:.18,part:'armR'},{parent:id+'_b'}),
    l3o(id+'_ll','왼다리',x-.16,.36,z,{mesh:M('cube','#33415c'),sx:.22,sy:.68,sz:.24,part:'legL'},{parent:id}),
    l3o(id+'_lr','오른다리',x+.16,.36,z,{mesh:M('cube','#33415c'),sx:.22,sy:.68,sz:.24,part:'legR'},{parent:id})];
}
function l27Code(n){
  const B=(k,todo,ans)=>lpBlank(n,k,todo,ans);
  return `using UnityEngine;

// 3D 캐릭터 조종: WASD · 방향키로 걷고, 걷는 동안은 걷기 모션 · 멈추면 대기 모션
// Space = 점프 모션 · E = 만세 모션 (모션 창에서 만든 내 모션)
// 한 번짜리 모션(점프 · 만세)이 나오는 동안 Play("Idle")을 불러도 끝까지 나온 뒤에 대기로 돌아간다.
public class CharacterMotion : MonoBehaviour
{
    public float moveSpeed = 3f;
    Motion3D motion;

    void Start()
    {
${B(4,`        // TODO ① 이 오브젝트의 3D 모션 컴포넌트를 꺼내 motion 에 넣기
`,`        motion = GetComponent<Motion3D>();
`)}    }

    void Update()
    {
        float h = Input.GetAxis("Horizontal");
        float v = Input.GetAxis("Vertical");
        Vector3 move = new Vector3(h, 0, v);
        bool walking = move.magnitude > 0.1f;
        if (walking)
        {
            transform.position += move.normalized * moveSpeed * Time.deltaTime;
            // 가는 쪽을 바라보기 (Y축 회전 · 자식 부위도 함께 돈다)
            transform.eulerAngles = new Vector3(0, Mathf.Atan2(move.x, move.z) * Mathf.Rad2Deg, 0);
        }
${B(4,`        // TODO ② 걸으면 "Walk", 멈추면 "Idle" 모션 틀기 (motion.Play)
`,`        if (walking)
            motion.Play("Walk");
        else
            motion.Play("Idle");
`)}${B(4,`        // TODO ③ Space → "Jump" · E → "만세"
`,`        if (Input.GetKeyDown(KeyCode.Space))
            motion.Play("Jump");
        if (Input.GetKeyDown(KeyCode.E))
            motion.Play("만세");
`)}    }
}
`;
}
function labMotion(n){
  const objs=[...l3Base(),l3Cam(null,2.6,-6.5)];
  objs.push(l3o('st1','받침대',-2.6,.15,1.5,{mesh:L3MESH('cylinder','#e9bd0c'),sx:1.2,sy:.15,sz:1.2,col3:L3COL()}),l3o('st2','상자',2.8,.5,2.2,{mesh:L3MESH('cube','#c98b4a'),ry:25,col3:L3COL()}));
  const extra={};
  if(n>=2){
    const mo=n===2?{clip:'walk'}:{clip:'idle'};
    const more=n>=4?{tag:'Player',scripts:[{id:'cms',sid:'sc_cm',vals:{}}]}:null;
    objs.push(...l27Human('bot','로봇',0,0,mo,more));
  }
  if(n>=4){extra.scripts=[{id:'sc_cm',name:'CharacterMotion',code:l27Code(n)}];extra.motions=[JSON.parse(JSON.stringify(L27_BANZAI))]}
  return lab3D('모션 광장',objs,extra);
}
/* 확인 도우미 */
const l27Root=()=>enObjs().find(o=>o.props&&o.props.motion3)||null;
const l27Roots=()=>enObjs().filter(o=>o.props&&o.props.motion3);
function l27Desc(r){if(!r)return[];const all=enObjs(),out=[],q=[r.id];while(q.length){const id=q.shift();all.forEach(o=>{if(o.parent===id){out.push(o);q.push(o.id)}})}return out}
const l27Motion=nm=>((EN.P&&EN.P.motions)||[]).find(m=>enIs(m.name,nm))||null;
const l27Big=(tr,min)=>Array.isArray(tr)&&tr.length>=2&&tr.some(k=>Math.abs(+k.rz||0)>=min||Math.abs(+k.rx||0)>=min);
const L27_HOW='<br><br><b>3D 모션 컴포넌트</b>: 계층 구조에서 캐릭터(맨 위 오브젝트)를 고르면 인스펙터에 「3D 모션」이 보여요. <b>모션 창 열기…</b>를 누르면 모션을 고르고 · 고치고 · 새로 만드는 창이 떠요.';
const L27={no:27,title:'3D 모션: 캐릭터 움직이기 · 내 모션 만들기 · 내보내기',clear:'통과했어요. 레슨 27 완료! 3D 캐릭터에 프리셋 모션을 입히고, 빠르기 · 세기로 느낌을 바꾸고, 모션 창에서 키를 찍어 「만세」 모션을 만들고, 스크립트에서 Play로 걷기 · 대기 · 점프를 바꾸고, 웹 게임과 유니티 프로젝트로 내보냈어요. 유니티에서도 같은 Motion3D 컴포넌트로 똑같이 움직여요.',
 lead:'3D 캐릭터는 몸통 · 머리 · 팔 · 다리 같은 부위가 함께 움직여야 살아 있어 보여요. 「3D 모션」 컴포넌트는 걷기 · 달리기 · 점프 · 춤 같은 모션을 고르기만 하면 부위들을 알아서 움직여 줘요. 모션 광장에서 모션을 고르고, 고치고, 직접 만들고, 스크립트로 바꾸고, 마지막엔 게임을 내보내요.'};
const L27P=[
{id:'mo-make',task:true,en:{proj:()=>labMotion(1)},title:'3D 캐릭터 만들고 모션 고르기',
 desc:'<b>게임 오브젝트</b> 창의 <b>3D 오브젝트 › 3D 캐릭터 (사람형)</b>을 누르면 몸통 · 머리 · 팔 · 다리가 자식으로 달린 캐릭터가 생겨요. 맨 위 오브젝트에 <b>3D 모션</b>(Motion3D) 컴포넌트가 붙어 있고, 자식 이름(머리 · 왼팔 …)으로 어느 부위인지 알아서 정해요.<br><br>인스펙터의 <b>모션</b> 칸에서 프리셋을 고르면 바로 바뀌어요. 「▶ 씬에서 미리보기」를 누르면 플레이하지 않고도 움직임을 볼 수 있어요.'+L27_HOW,
 goal:'3D 캐릭터를 만들고 모션을 「춤 (Dance)」으로 바꾼 뒤 플레이해 보세요.',
 checks:[
  {t:'<b>게임 오브젝트</b> 창 › <b>3D 캐릭터 (사람형)</b> 만들기',ok:()=>{const r=l27Root();return!!r&&l27Desc(r).length>=5}},
  {t:'인스펙터 <b>3D 모션 › 모션</b> = <b>춤 (Dance)</b>',ok:()=>l27Roots().some(o=>o.props.motion3.clip==='dance')},
  {t:'<b>▶ 플레이</b> → 캐릭터가 춤추는 것 보기',ok:()=>enEv('play')&&l27Roots().some(o=>o.props.motion3.clip==='dance')}],
 hint:'게임 오브젝트 창이 안 보이면 아래쪽 패널의 「게임 오브젝트」 탭을 누르세요. 계층 구조 빈 곳 우클릭으로도 만들 수 있어요.\n\n주인공 캡슐에 가려 잘 안 보이면 씬 뷰에서 캐릭터를 이동 도구(W)로 옮기세요. 자식 부위가 함께 따라와요.'},
{id:'mo-tune',task:true,en:{proj:()=>labMotion(2),sel:'bot'},title:'빠르기 · 세기로 느낌 바꾸기',
 desc:'같은 걷기 모션이라도 <b>빠르기</b>(재생 속도)와 <b>세기</b>(팔다리를 움직이는 크기)를 바꾸면 느낌이 완전히 달라져요.<br><br>· 빠르기 0.5 = 두 배 느리게 · 2 = 두 배 빠르게<br>· 세기 0.5 = 살짝 · 1.5 = 크게 휘적휘적<br><br>로봇은 지금 걷기 모션이에요. 느긋하게 큰 걸음으로 걷는 거인처럼 바꿔 봐요.'+L27_HOW,
 goal:'로봇의 걷기 모션을 빠르기 0.7 이하 · 세기 1.4 이상으로 바꾸고 플레이해 보세요.',
 checks:[
  {t:'로봇의 <b>3D 모션 › 모션</b>은 <b>걷기 (Walk)</b> 그대로',ok:()=>{const o=enO('로봇');return!!o&&o.props.motion3&&o.props.motion3.clip==='walk'}},
  {t:'<b>빠르기</b> 0.7 이하',ok:()=>{const o=enO('로봇');return!!o&&o.props.motion3&&+o.props.motion3.speed<=.7}},
  {t:'<b>세기</b> 1.4 이상',ok:()=>{const o=enO('로봇');return!!o&&o.props.motion3&&+o.props.motion3.amount>=1.4}},
  {t:'<b>▶ 플레이</b> → 느릿느릿 크게 걷는 로봇 보기',ok:()=>enEv('play')&&(()=>{const o=enO('로봇');return!!o&&+o.props.motion3.speed<=.7&&+o.props.motion3.amount>=1.4})()}],
 hint:'인스펙터의 S(빠르기) · A(세기) 글자를 좌우로 끌어도 값이 바뀌어요.\n모션 창(모션 창 열기…)의 빠르기 · 세기 슬라이더로 바꿔도 같아요.\n\n세기를 0으로 하면 멈춘 것처럼, 2 이상이면 과장된 만화 같은 움직임이 돼요.'},
{id:'mo-key',task:true,en:{proj:()=>labMotion(3),sel:'bot'},title:'내 모션 만들기: 키를 찍어 「만세」',
 desc:'프리셋에 없는 동작은 <b>모션 창</b>에서 직접 만들어요. 모션은 <b>키</b>(그 순간의 자세)를 몇 개 찍으면 그 사이를 부드럽게 이어 줘요.<br><br>① <b>모션 창 열기…</b> → <b>＋ 새 모션</b> → 이름을 <b>만세</b>로<br>② 부위 단추에서 <b>오른팔</b> → 타임라인을 눌러 시간을 고르고 <b>회전 Z</b> 슬라이더를 움직이면 그 시간에 키가 생겨요(자동 키)<br>③ 0초에는 0 · 0.4초쯤에는 <b>150 이상</b>으로 팔을 번쩍<br>④ <b>좌우 대칭 복사</b>를 누르면 왼팔에도 반대로 복사돼요<br>⑤ <b>이 모션 쓰기</b>'+L27_HOW,
 goal:'「만세」 모션을 만들어 양팔을 번쩍 들게 하고, 로봇의 모션으로 정해 플레이하세요.',
 checks:[
  {t:'모션 창 → <b>＋ 새 모션</b> · 이름 <b>만세</b>',ok:()=>!!l27Motion('만세')},
  {t:'<b>오른팔</b>에 키 2개 이상 · 회전이 <b>90° 이상</b>인 키',ok:()=>{const m=l27Motion('만세');return!!m&&l27Big(m.tracks&&m.tracks.armR,90)}},
  {t:'<b>왼팔</b>도 키 2개 이상 · 90° 이상 (좌우 대칭 복사)',ok:()=>{const m=l27Motion('만세');return!!m&&l27Big(m.tracks&&m.tracks.armL,90)}},
  {t:'<b>이 모션 쓰기</b> → 로봇의 모션 = 만세 · <b>▶ 플레이</b>',ok:()=>{const m=l27Motion('만세'),o=enO('로봇');return!!m&&!!o&&o.props.motion3&&o.props.motion3.clip===m.id&&enEv('play')}}],
 hint:'키는 타임라인의 ◆예요. ◆를 끌면 시간을 옮길 수 있고, 키 위에서 「키 삭제」로 지워요.\n「◀ 이전 키 · 다음 키 ▶」로 키 사이를 오가며 자세를 확인해요.\n\n회전 Z는 팔을 옆으로 드는 방향이에요. 오른팔은 +, 왼팔은 −로 들면 바깥으로 올라가요(좌우 대칭 복사가 알아서 바꿔 줘요).\n\n프리셋을 고치고 싶으면 「복사해서 고치기」로 내 모션을 만든 뒤 키를 바꾸면 돼요.'},
{id:'mo-script',task:true,en:{proj:()=>labMotion(4),sel:'bot'},title:'스크립트로 모션 바꾸기 (Motion3D.Play)',
 desc:'게임에서는 상황에 따라 모션을 바꿔요. 걸으면 걷기, 멈추면 대기, 키를 누르면 점프! 스크립트에서 <code>GetComponent&lt;Motion3D&gt;()</code>로 컴포넌트를 꺼내고 <code>Play("이름")</code>을 불러요.<pre>motion = GetComponent&lt;Motion3D&gt;();\nmotion.Play("Walk");   // 프리셋 영어 이름 · 한글 이름 · 내 모션 이름 모두 돼요\nmotion.CrossFade("Run", 0.3f);  // 0.3초 동안 섞으며 바꾸기</pre>같은 모션을 매 프레임 Play해도 처음부터 다시 시작하지 않아요. 점프 · 만세처럼 <b>한 번짜리 모션</b>이 나오는 동안 Play("Idle")을 부르면 끝난 뒤에 대기로 돌아가요.<br><br>로봇에는 <b>CharacterMotion</b> 스크립트가 붙어 있고, 프로젝트에 내 모션 「만세」가 들어 있어요.<br><br><b>스크립트 여는 법</b>: 로봇을 고르고 인스펙터의 CharacterMotion 칸에서 <b>스크립트 편집</b>. TODO를 채우고 Ctrl+S.',
 goal:'TODO ①②③을 채워 WASD로 걷고 Space로 점프, E로 만세를 하게 하세요.',
 checks:[
  {t:'① <code>motion = GetComponent&lt;Motion3D&gt;();</code>',ok:()=>/motion\s*=\s*GetComponent\s*<\s*Motion3D\s*>\s*\(\s*\)/.test(lpCode('CharacterMotion'))},
  {t:'② 걸으면 <code>motion.Play("Walk");</code> · 아니면 <code>motion.Play("Idle");</code>',ok:()=>{const c=lpCode('CharacterMotion');return/\.\s*Play\s*\(\s*"(Walk|walk|걷기)"\s*\)/.test(c)&&/\.\s*Play\s*\(\s*"(Idle|idle|대기)"\s*\)/.test(c)}},
  {t:'③ Space → <code>motion.Play("Jump");</code> · E → <code>motion.Play("만세");</code>',ok:()=>{const c=lpCode('CharacterMotion');return/\.\s*Play\s*\(\s*"(Jump|jump|점프)"\s*\)/.test(c)&&/\.\s*Play\s*\(\s*"만세"\s*\)/.test(c)}},
  {t:'<b>▶ 플레이</b> → 게임 화면을 누르고 WASD로 걷기 (걷기 모션)',ok:()=>enEv('motion:play:walk')},
  {t:'<b>Space</b> 점프 · <b>E</b> 만세',ok:()=>enEv('motion:play:jump')&&enEv('motion:play:만세')}],
 hint:'void Start() 안 TODO ①:\nmotion = GetComponent<Motion3D>();\n\nvoid Update() 아래쪽 TODO ②:\nif (walking)\n    motion.Play("Walk");\nelse\n    motion.Play("Idle");\n\nTODO ③:\nif (Input.GetKeyDown(KeyCode.Space))\n    motion.Play("Jump");\nif (Input.GetKeyDown(KeyCode.E))\n    motion.Play("만세");\n\n"Run"으로 바꾸면 달리고, motion.speed = 1.5f; 처럼 빠르기도 스크립트로 바꿀 수 있어요.'},
{id:'mo-export',task:true,en:{proj:()=>labMotion(5),sel:'bot'},title:'게임 내보내기: 웹 게임 · 유니티 프로젝트',
 desc:'다 만든 게임은 엔진 밖으로 내보낼 수 있어요. 메뉴 <b>파일</b>에서:<br><br>· <b>웹 게임으로 내보내기 (HTML · CSS · JS · 에셋)</b> — 편집기 없이 바로 플레이되는 폴더(ZIP). index.html을 더블클릭하면 실행되고, 폴더째 홈페이지 · itch.io에 올릴 수 있어요.<br>· <b>유니티 프로젝트로 내보내기</b> — 씬 · 오브젝트 · 컴포넌트 · C# 스크립트 · 3D 모션 · UI가 들어 있는 유니티 프로젝트(ZIP). Unity Hub에서 폴더를 열면 「씬으로 만들까요?」 창이 뜨고, 로봇은 유니티에서도 같은 Motion3D 컴포넌트로 움직여요.',
 goal:'파일 메뉴에서 웹 게임과 유니티 프로젝트로 한 번씩 내보내 보세요.',
 checks:[
  {t:'<b>파일 › 웹 게임으로 내보내기</b> → <b>ZIP 만들기</b>',ok:()=>enEv('export:html')},
  {t:'<b>파일 › 유니티 프로젝트로 내보내기</b> → <b>ZIP 만들기</b>',ok:()=>enEv('export:unity')}],
 hint:'ZIP을 풀고 index.html을 열면 로봇이 바로 움직여요(WASD · Space · E).\n유니티: Unity Hub › 추가 › 디스크에서 추가 → 「… (Unity)」 폴더. 처음 열 때 패키지를 받느라 몇 분 걸려요.\n자세한 내용은 ZIP 안의 README.txt에 있어요.'}
];

/* ===================== 레슨 소개 · 번역 ===================== */
if(window.PV_DATA){
PV_DATA['lesson-26']={intro:'게임을 껐다 켜도 모은 동전 · 마지막 자리 · 설정이 남아 있어야 이어하기가 된다. 보물 정원에서 PlayerPrefs로 숫자 · 소수 · 설정을 저장하고 불러오고, 저장을 지우고, 마지막에는 JsonUtility로 여러 값을 한 슬롯에 담는다.',
 s:[{h:'PlayerPrefs는 이름 → 값 저장소다',p:['SetInt · SetFloat · SetString으로 쓰고, GetInt · GetFloat · GetString으로 읽는다. 읽을 때 두 번째 값은 저장한 적이 없을 때 돌려줄 기본값이다.','이 엔진에서는 브라우저에 프로젝트별로 남고, 유니티에서는 컴퓨터의 레지스트리 · 설정 파일에 남는다. 코드는 같다.'],code:'PlayerPrefs.SetInt("coins", coins);\ncoins = PlayerPrefs.GetInt("coins", 0);',ct:'저장 · 불러오기'},
  {h:'저장이 있을 때만 불러온다',p:'처음 하는 사람에게는 저장이 없다. HasKey로 먼저 확인하지 않으면 위치가 0, 0으로 가 버린다. 위치처럼 Vector2인 값은 x · y를 SetFloat로 따로 저장한다.',code:'if (PlayerPrefs.HasKey("spotX"))\n    Hero.main.position = new Vector2(PlayerPrefs.GetFloat("spotX"), PlayerPrefs.GetFloat("spotY"));',ct:'이어하기'},
  {h:'bool은 1 · 0으로',p:'PlayerPrefs에는 bool 함수가 없다. 켜짐 = 1 · 꺼짐 = 0으로 바꿔 저장하고, 읽을 때 == 1로 다시 bool로 만든다.'},
  {h:'JSON 슬롯',p:['JsonUtility.ToJson(this)는 스크립트의 public 변수들을 JSON 글자 한 줄로 바꾼다. SetString으로 저장하면 값이 몇 개든 한 번에 저장된다.','FromJsonOverwrite(json, this)는 그 글자로 변수들을 덮어쓴다. 이름만 바꾸면 슬롯을 여러 개 둘 수 있다.']}],
 terms:[['PlayerPrefs','게임을 꺼도 남는 이름 → 값 저장소다.'],['HasKey','그 이름으로 저장한 적이 있는지 알려 준다.'],['DeleteAll','이 게임의 저장을 모두 지운다.'],['JsonUtility','변수들을 JSON 글자로 바꾸고, 다시 변수로 되돌린다.']]};
PV_DATA['lesson-27']={intro:'3D 캐릭터는 몸통 · 머리 · 팔 · 다리가 함께 움직여야 살아 있어 보인다. 3D 모션 컴포넌트로 프리셋 모션을 입히고, 빠르기 · 세기로 느낌을 바꾸고, 모션 창에서 키를 찍어 내 모션을 만들고, 스크립트로 바꾸고, 마지막에 웹 게임과 유니티 프로젝트로 내보낸다.',
 s:[{h:'부위와 모션',p:['3D 캐릭터 (사람형)은 맨 위 오브젝트 아래에 몸통 · 머리 · 팔 · 다리가 자식으로 달린 모델이다. 3D 모션 컴포넌트는 자식의 이름이나 「모션 부위」로 어느 부위인지 알아낸다.','팔 · 다리는 위 끝(어깨 · 엉덩이)을, 머리 · 몸통은 아래 끝을 축으로 돈다. 저장된 위치는 바뀌지 않고 그릴 때만 움직여서 콜라이더와 물리는 그대로다.']},
  {h:'프리셋 12가지',p:'대기 · 걷기 · 달리기 · 점프 · 손 흔들기 · 공격 · 회전 · 둥실 · 춤 · 끄덕이기 · 맞음 · 쓰러짐. 빠르기는 재생 속도, 세기는 움직임의 크기다.'},
  {h:'키를 찍어 내 모션 만들기',p:'모션 창에서 부위를 고르고 시간을 고른 뒤 회전 · 이동 슬라이더를 움직이면 그 시간에 키가 생긴다. 키 사이는 부드럽게 이어진다. 프리셋을 「복사해서 고치기」로 내 모션으로 만들어 고칠 수도 있다.'},
  {h:'스크립트로 바꾸기',p:'GetComponent<Motion3D>()로 꺼내 Play("이름")을 부른다. 같은 모션을 매 프레임 불러도 처음부터 다시 시작하지 않고, 한 번짜리 모션이 끝나면 반복 모션으로 돌아간다.',code:'motion = GetComponent<Motion3D>();\nif (walking) motion.Play("Walk");\nelse motion.Play("Idle");\nif (Input.GetKeyDown(KeyCode.Space)) motion.Play("Jump");',ct:'모션 바꾸기'},
  {h:'내보내기',p:'파일 › 웹 게임으로 내보내기는 index.html만 열면 되는 실행 폴더를, 유니티 프로젝트로 내보내기는 같은 Motion3D 컴포넌트가 들어 있는 유니티 프로젝트를 ZIP으로 만든다.'}],
 terms:[['Motion3D','3D 오브젝트와 자식 부위를 모션으로 움직이는 컴포넌트다.'],['키','그 순간의 자세다. 키 사이는 저절로 이어진다.'],['세기','팔다리를 움직이는 크기의 배율이다.'],['CrossFade','두 모션을 잠깐 섞으며 바꾼다.']]};
}
if(window.TI18N)TI18N.add({
 "저장과 불러오기: PlayerPrefs · 이어하기 · 설정 · JSON 슬롯":["Save & Load: PlayerPrefs · Continue · Settings · JSON slots","セーブとロード：PlayerPrefs・続きから・設定・JSON スロット","保存与读取：PlayerPrefs · 继续游戏 · 设置 · JSON 存档位"],
 "동전 수 기억하기 (GetInt · SetInt)":["Remember coins (GetInt · SetInt)","コインの数を覚える (GetInt・SetInt)","记住金币数 (GetInt · SetInt)"],"깃발에서 이어하기 (SetFloat · HasKey)":["Continue from the flag (SetFloat · HasKey)","旗から続ける (SetFloat・HasKey)","从旗帜处继续 (SetFloat · HasKey)"],
 "설정 저장하기 (bool → 1 · 0)":["Save settings (bool → 1 · 0)","設定を保存 (bool → 1・0)","保存设置 (bool → 1 · 0)"],"새로 시작하기 (DeleteAll · DeleteKey)":["Start over (DeleteAll · DeleteKey)","最初から (DeleteAll・DeleteKey)","重新开始 (DeleteAll · DeleteKey)"],"저장 슬롯: JSON으로 한 번에 (JsonUtility)":["Save slots: all at once with JSON (JsonUtility)","セーブスロット：JSON でまとめて (JsonUtility)","存档位：用 JSON 一次保存 (JsonUtility)"],
 "3D 모션: 캐릭터 움직이기 · 내 모션 만들기 · 내보내기":["3D Motion: animate characters · make your own motion · export","3D モーション：キャラを動かす・自作モーション・書き出し","3D 动作：让角色动起来 · 制作自己的动作 · 导出"],
 "3D 캐릭터 만들고 모션 고르기":["Make a 3D character and pick a motion","3D キャラを作ってモーションを選ぶ","创建 3D 角色并选择动作"],"빠르기 · 세기로 느낌 바꾸기":["Change the feel with speed · strength","速さ・強さで雰囲気を変える","用速度 · 幅度改变感觉"],"내 모션 만들기: 키를 찍어 「만세」":["Make your own motion: key a “Hooray”","自作モーション：キーで「バンザイ」","制作自己的动作：用关键帧做“万岁”"],
 "스크립트로 모션 바꾸기 (Motion3D.Play)":["Switch motions from script (Motion3D.Play)","スクリプトでモーション切り替え (Motion3D.Play)","用脚本切换动作 (Motion3D.Play)"],"게임 내보내기: 웹 게임 · 유니티 프로젝트":["Export the game: web game · Unity project","ゲームの書き出し：Web ゲーム・Unity プロジェクト","导出游戏：网页游戏 · Unity 项目"],
 "저장과 불러오기":["Save & Load","セーブとロード","保存与读取"],"3D 모션":["3D Motion","3D モーション","3D 动作"],"이어하기":["Continue","続きから","继续"],"설정 저장":["Save settings","設定の保存","保存设置"],"모션 창":["Motion window","モーションウィンドウ","动作窗口"],"내보내기":["Export","書き出し","导出"]
});
