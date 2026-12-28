/* 路線資料。每站一行：站名|假名|羅馬字|距起點公里|往下一站的景色|隧道比例|該區間速限
   要新增路線，照格式加一筆即可。公里數為實際里程（上越、九州、西九州、北海道為營業里程）。
   區間速限除了各線最高速度以外，都是遊戲用的簡化值。 */
const LINES = [
{ id:'tokaido', name:'東海道新幹線', c:'#1b62b5', c2:'#ffffff', cars:16, vmax:285, rmin:2500,
  svc:[['こだま','各站停車',null],['のぞみ','最速達',['東京','品川','新横浜','名古屋','京都','新大阪']],['ひかり','特急',['東京','品川','新横浜','静岡','浜松','名古屋','米原','京都','新大阪']]],
  st:`東京|とうきょう|Tōkyō|0|city|0|110
品川|しながわ|Shinagawa|6.8|city|0|170
新横浜|しんよこはま|Shin-Yokohama|25.5|sub|0.12|285
小田原|おだわら|Odawara|76.7|seaL|0.4|285
熱海|あたみ|Atami|95.4|mtn|0.6|285
三島|みしま|Mishima|111.3|fuji|0|285
新富士|しんふじ|Shin-Fuji|135.0|fuji|0.15|285
静岡|しずおか|Shizuoka|167.4|hill|0.2|285
掛川|かけがわ|Kakegawa|211.3|field|0|285
浜松|はままつ|Hamamatsu|238.9|seaL|0|285
豊橋|とよはし|Toyohashi|274.2|field|0.08|285
三河安城|みかわあんじょう|Mikawa-Anjō|312.8|sub|0|285
名古屋|なごや|Nagoya|342.0|field|0|285
岐阜羽島|ぎふはしま|Gifu-Hashima|367.1|snow|0.15|285
米原|まいばら|Maibara|408.2|field|0.08|285
京都|きょうと|Kyōto|476.3|sub|0.1|285
新大阪|しんおおさか|Shin-Ōsaka|515.4|city|0|285` },
{ id:'sanyo', name:'山陽新幹線', c:'#2b4c8c', c2:'#e9ecef', cars:16, vmax:300, rmin:4000,
  svc:[['こだま','各站停車',null],['のぞみ','最速達',['新大阪','新神戸','岡山','広島','小倉','博多']],['さくら','特急',['新大阪','新神戸','姫路','岡山','福山','広島','新山口','小倉','博多']]],
  st:`新大阪|しんおおさか|Shin-Ōsaka|0|city|0.5|300
新神戸|しんこうべ|Shin-Kōbe|32.6|mtn|0.75|300
西明石|にしあかし|Nishi-Akashi|54.8|sub|0|300
姫路|ひめじ|Himeji|85.9|hill|0.4|300
相生|あいおい|Aioi|105.9|mtn|0.6|300
岡山|おかやま|Okayama|160.9|field|0.1|300
新倉敷|しんくらしき|Shin-Kurashiki|186.7|hill|0.4|300
福山|ふくやま|Fukuyama|217.7|hill|0.5|300
新尾道|しんおのみち|Shin-Onomichi|235.1|mtn|0.6|300
三原|みはら|Mihara|245.6|mtn|0.7|300
東広島|ひがしひろしま|Higashi-Hiroshima|276.5|mtn|0.6|300
広島|ひろしま|Hiroshima|305.8|seaL|0.5|300
新岩国|しんいわくに|Shin-Iwakuni|350.0|mtn|0.65|300
徳山|とくやま|Tokuyama|388.1|seaL|0.4|300
新山口|しんやまぐち|Shin-Yamaguchi|429.2|hill|0.4|300
厚狭|あさ|Asa|453.3|hill|0.4|300
新下関|しんしものせき|Shin-Shimonoseki|477.1|sub|0.8|300
小倉|こくら|Kokura|497.8|mtn|0.6|300
博多|はかた|Hakata|553.7|city|0|300` },
{ id:'tohoku', name:'東北新幹線', c:'#12a37a', c2:'#f6f8f7', cars:10, vmax:320, rmin:4000,
  svc:[['やまびこ・はやて','各站停車',null],['はやぶさ','最速達',['東京','上野','大宮','仙台','盛岡','新青森']],['はやぶさ','特急',['東京','上野','大宮','仙台','古川','一ノ関','北上','盛岡','二戸','八戸','七戸十和田','新青森']]],
  st:`東京|とうきょう|Tōkyō|0|city|0.4|110
上野|うえの|Ueno|3.6|city|0.2|130
大宮|おおみや|Ōmiya|31.3|sub|0|275
小山|おやま|Oyama|80.3|field|0|275
宇都宮|うつのみや|Utsunomiya|109.0|field|0.1|320
那須塩原|なすしおばら|Nasushiobara|152.4|hill|0.3|320
新白河|しんしらかわ|Shin-Shirakawa|178.4|hill|0.4|320
郡山|こおりやま|Kōriyama|213.9|mtn|0.5|320
福島|ふくしま|Fukushima|255.1|mtn|0.6|320
白石蔵王|しろいしざおう|Shiroishi-Zaō|286.2|field|0.1|320
仙台|せんだい|Sendai|325.4|field|0.1|320
古川|ふるかわ|Furukawa|363.8|field|0|320
くりこま高原|くりこまこうげん|Kurikoma-Kōgen|385.7|hill|0.35|320
一ノ関|いちのせき|Ichinoseki|406.3|hill|0.4|320
水沢江刺|みずさわえさし|Mizusawa-Esashi|431.3|field|0.05|320
北上|きたかみ|Kitakami|448.6|field|0.05|320
新花巻|しんはなまき|Shin-Hanamaki|463.1|field|0.1|320
盛岡|もりおか|Morioka|496.5|mtn|0.5|260
いわて沼宮内|いわてぬまくない|Iwate-Numakunai|527.6|mtn|0.85|260
二戸|にのへ|Ninohe|562.2|mtn|0.7|260
八戸|はちのへ|Hachinohe|593.1|hill|0.4|260
七戸十和田|しちのへとわだ|Shichinohe-Towada|629.2|snow|0.7|260
新青森|しんあおもり|Shin-Aomori|674.9|field|0|260` },
{ id:'hokkaido', name:'北海道新幹線', c:'#7a4fa3', c2:'#f6f8f7', cars:10, vmax:260, rmin:4000,
  svc:[['はやぶさ','各站停車',null],['はやぶさ','最速達',['新青森','新函館北斗']]],
  st:`新青森|しんあおもり|Shin-Aomori|0|snow|0.3|260
奥津軽いまべつ|おくつがるいまべつ|Okutsugaru-Imabetsu|38.5|seikan|0.8|160
木古内|きこない|Kikonai|113.3|seaR|0.3|260
新函館北斗|しんはこだてほくと|Shin-Hakodate-Hokuto|148.8|snow|0|260` },
{ id:'joetsu', name:'上越新幹線', c:'#d2477a', c2:'#f4f1ea', cars:12, vmax:275, rmin:4000,
  svc:[['とき','各站停車',null],['とき','最速達',['東京','上野','大宮','新潟']],['とき','特急',['東京','上野','大宮','高崎','越後湯沢','長岡','燕三条','新潟']]],
  st:`東京|とうきょう|Tōkyō|0|city|0.4|110
上野|うえの|Ueno|3.6|city|0.2|130
大宮|おおみや|Ōmiya|30.3|sub|0|275
熊谷|くまがや|Kumagaya|64.7|field|0|275
本庄早稲田|ほんじょうわせだ|Honjō-Waseda|86.0|field|0.05|275
高崎|たかさき|Takasaki|105.0|mtn|0.8|275
上毛高原|じょうもうこうげん|Jōmō-Kōgen|151.6|snow|0.9|275
越後湯沢|えちごゆざわ|Echigo-Yuzawa|199.2|snow|0.6|275
浦佐|うらさ|Urasa|228.9|snow|0.7|275
長岡|ながおか|Nagaoka|270.6|field|0.05|275
燕三条|つばめさんじょう|Tsubame-Sanjō|293.8|field|0|275
新潟|にいがた|Niigata|333.9|city|0|275` },
{ id:'hokuriku', name:'北陸新幹線', c:'#a5743a', c2:'#f1efe6', cars:12, vmax:260, rmin:4000,
  svc:[['はくたか','各站停車',null],['かがやき','最速達',['高崎','長野','富山','金沢','福井','敦賀']],['はくたか','特急',['高崎','軽井沢','長野','飯山','上越妙高','糸魚川','黒部宇奈月温泉','富山','新高岡','金沢','小松','福井','敦賀']]],
  st:`高崎|たかさき|Takasaki|0|hill|0.4|260
安中榛名|あんなかはるな|Annaka-Haruna|18.5|mtn|0.85|260
軽井沢|かるいざわ|Karuizawa|41.8|hill|0.3|260
佐久平|さくだいら|Sakudaira|59.4|mtn|0.5|260
上田|うえだ|Ueda|84.2|mtn|0.6|260
長野|ながの|Nagano|117.4|snow|0.5|260
飯山|いいやま|Iiyama|147.3|snow|0.85|260
上越妙高|じょうえつみょうこう|Jōetsumyōkō|176.9|mtn|0.6|260
糸魚川|いといがわ|Itoigawa|213.9|seaR|0.6|260
黒部宇奈月温泉|くろべうなづきおんせん|Kurobe-Unazukionsen|253.1|snow|0|260
富山|とやま|Toyama|286.9|field|0|260
新高岡|しんたかおか|Shin-Takaoka|305.8|field|0.2|260
金沢|かなざわ|Kanazawa|345.5|sub|0|260
小松|こまつ|Komatsu|372.6|field|0|260
加賀温泉|かがおんせん|Kagaonsen|387.1|hill|0.3|260
芦原温泉|あわらおんせん|Awaraonsen|403.5|field|0|260
福井|ふくい|Fukui|421.5|field|0.05|260
越前たけふ|えちぜんたけふ|Echizen-Takefu|440.5|mtn|0.75|260
敦賀|つるが|Tsuruga|470.6|mtn|0|260` },
{ id:'kyushu', name:'九州新幹線', c:'#c8102e', c2:'#fbfaf5', cars:8, vmax:260, rmin:4000,
  svc:[['つばめ','各站停車',null],['みずほ','最速達',['博多','熊本','鹿児島中央']],['さくら','特急',['博多','新鳥栖','久留米','熊本','新八代','川内','鹿児島中央']]],
  st:`博多|はかた|Hakata|0|sub|0.45|260
新鳥栖|しんとす|Shin-Tosu|28.6|field|0|260
久留米|くるめ|Kurume|35.7|field|0|260
筑後船小屋|ちくごふなごや|Chikugo-Funagoya|51.5|field|0.05|260
新大牟田|しんおおむた|Shin-Ōmuta|69.3|hill|0.4|260
新玉名|しんたまな|Shin-Tamana|90.4|hill|0.4|260
熊本|くまもと|Kumamoto|118.4|field|0|260
新八代|しんやつしろ|Shin-Yatsushiro|151.3|mtn|0.8|260
新水俣|しんみなまた|Shin-Minamata|194.1|seaR|0.4|260
出水|いずみ|Izumi|210.1|mtn|0.7|260
川内|せんだい|Sendai|242.8|mtn|0.8|260
鹿児島中央|かごしまちゅうおう|Kagoshima-Chūō|288.9|city|0|260` },
{ id:'nishikyushu', name:'西九州新幹線', c:'#e0322b', c2:'#ffffff', cars:6, vmax:260, rmin:4000,
  svc:[['かもめ','各站停車',null],['かもめ','最速達',['武雄温泉','長崎']]],
  st:`武雄温泉|たけおおんせん|Takeo-Onsen|0|mtn|0.5|260
嬉野温泉|うれしのおんせん|Ureshino-Onsen|10.9|mtn|0.6|260
新大村|しんおおむら|Shin-Ōmura|32.2|seaR|0.3|260
諫早|いさはや|Isahaya|44.7|mtn|0.7|260
長崎|ながさき|Nagasaki|69.6|city|0|260` }
];
const BIG = new Set('東京 品川 新横浜 名古屋 京都 新大阪 上野 大宮 仙台 盛岡 岡山 広島 小倉 博多 熊本 鹿児島中央 金沢 富山 長野 高崎 新潟 静岡 浜松 長崎 福井'.split(' '));
for (const L of LINES) L.st = L.st.split('\n').map(r => { const [n,k,r2,km,sc,t,v] = r.split('|'); return {n,k,r:r2,km:+km,sc,tun:+t,v:+v,big:BIG.has(n)}; });
if (typeof module !== 'undefined') module.exports = { LINES };
