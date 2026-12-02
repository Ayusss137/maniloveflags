# Curated, sourced flag history for Flag Atlas.
# Each record: from / to (ISO date or year, None = present), file (Wikimedia Commons file name)
# or local (country code of a bundled flag-icons SVG), status, note (context), source.
# Only facts documented in the cited articles are included. Where we are unsure, we leave a gap
# (the UI will say "Historical data unavailable") rather than guess.

W = lambda t: {"label": f"Wikipedia — {t.replace('_', ' ')}", "url": f"https://en.wikipedia.org/wiki/{t}"}

CURATED = {
 "c:FRA": {
  "records": [
   {"from": "1794-02-15", "to": "1814", "file": "Flag of France (1794–1815, 1830–1974, 2020–present).svg", "title": "Tricolour (First Republic & Empire)", "note": "The blue-white-red tricolour was adopted as the national flag on 15 February 1794 (27 Pluviôse, Year II).", "source": W("Flag_of_France")},
   {"from": "1814", "to": "1830", "file": "Flag of the Kingdom of France (1814-1830).svg", "title": "White flag of the Bourbon Restoration", "note": "Under the Bourbon Restoration the white royal flag replaced the tricolour (with a brief return of the tricolour during the Hundred Days in 1815).", "source": W("Flag_of_France")},
   {"from": "1830-08-01", "to": None, "local": "fr", "title": "Tricolour", "note": "The tricolour was restored after the July Revolution of 1830 and has been the national flag since. Article 2 of the 1958 Constitution names it as the national emblem.", "source": W("Flag_of_France")},
  ],
  "symbolism": [
   {"element": "Blue and red", "meaning": "Traditional colours of Paris, associated with the 1789 Revolution.", "source": W("Flag_of_France")},
   {"element": "White", "meaning": "Historically associated with the French monarchy; its combination with the Paris colours is often read as uniting the nation.", "source": W("Flag_of_France")},
  ],
  "related": ["c:ITA", "c:BEL", "c:NLD", "c:RUS"],
 },
 "c:DEU": {
  "records": [
   {"from": "1867", "to": "1918-11-09", "file": "Flag of Germany (1867–1918).svg", "title": "Black-white-red (North German Confederation / German Empire)", "note": "Black-white-red was adopted by the North German Confederation in 1867 and kept by the German Empire from 1871.", "source": W("Flag_of_Germany")},
   {"from": "1919-08-11", "to": "1933-03-12", "file": "Flag of Germany (3-2 aspect ratio).svg", "title": "Black-red-gold (Weimar Republic)", "note": "The Weimar Constitution of 1919 made black-red-gold the national colours.", "source": W("Flag_of_Germany")},
   {"from": "1933-03-12", "to": "1935-09-15", "file": "Flag of Germany (1867–1918).svg", "title": "Black-white-red (reinstated)", "note": "In March 1933 black-white-red was reinstated, flown jointly with the Nazi party flag.", "source": W("Flag_of_Germany")},
   {"from": "1935-09-15", "to": "1945-05-08", "file": "Flag of Germany (1935–1945).svg", "title": "Flag of Nazi Germany", "note": "Made the sole national flag by the Reich Flag Law of 15 September 1935; abolished after Germany's defeat in 1945.", "source": W("Flag_of_Germany")},
   {"from": "1945-05-08", "to": "1949-05-23", "none": True, "title": "No national flag (Allied occupation)", "note": "Under Allied occupation Germany had no national flag of its own.", "source": W("Flag_of_Germany")},
   {"from": "1949-05-23", "to": None, "local": "de", "title": "Black-red-gold (Federal Republic)", "note": "Adopted by the Federal Republic in its Basic Law of 23 May 1949; it became the flag of reunified Germany in 1990.", "source": W("Flag_of_Germany")},
  ],
  "symbolism": [
   {"element": "Black, red and gold", "meaning": "Linked to the uniforms of the Lützow Free Corps in the Napoleonic Wars and to the liberal and democratic movement of 1848.", "source": W("Flag_of_Germany")},
  ],
  "related": ["h:gdr", "c:BEL", "c:AUT"],
 },
 "h:gdr": {
  "name": "East Germany", "official": "German Democratic Republic", "level": "Former country",
  "records": [
   {"from": "1949-10-07", "to": "1959-10-01", "file": "Flag of Germany (3-2 aspect ratio).svg", "title": "Black-red-gold (plain)", "note": "From 1949 to 1959 the GDR used the same plain black-red-gold tricolour as West Germany.", "source": W("Flag_of_East_Germany")},
   {"from": "1959-10-01", "to": "1990-10-03", "file": "Flag of East Germany.svg", "title": "Black-red-gold with state emblem", "note": "On 1 October 1959 the hammer-and-compass emblem was added. The flag fell out of use when Germany reunified on 3 October 1990.", "source": W("Flag_of_East_Germany")},
  ],
  "symbolism": [{"element": "Hammer, compass and rye wreath", "meaning": "Represent workers, the intelligentsia and farmers.", "source": W("Flag_of_East_Germany")}],
  "related": ["c:DEU"],
 },
 "c:IND": {
  "records": [
   {"from": "1858", "to": "1947-08-15", "local": "gb", "title": "Union Flag (British Raj)", "note": "During British rule the Union Flag was the official flag. 'Star of India' ensigns were used to represent British India in some contexts.", "source": W("Flag_of_India")},
   {"from": "1947-08-15", "to": None, "local": "in", "title": "Tiranga", "note": "Adopted by the Constituent Assembly on 22 July 1947 and in use since independence on 15 August 1947. Its use is governed by the Flag Code of India.", "source": W("Flag_of_India")},
  ],
  "symbolism": [
   {"element": "Saffron", "meaning": "Courage and sacrifice (one commonly cited interpretation). S. Radhakrishnan described it as renunciation.", "source": W("Flag_of_India")},
   {"element": "White", "meaning": "Truth and peace; light and the path of truth.", "source": W("Flag_of_India")},
   {"element": "Green", "meaning": "Relation to the soil and plant life; faith and fertility.", "source": W("Flag_of_India")},
   {"element": "Ashoka Chakra (24 spokes)", "meaning": "The wheel of dharma (law), taken from the Lion Capital of Ashoka at Sarnath.", "source": W("Flag_of_India")},
  ],
  "related": ["c:NER", "c:IRL", "c:CIV"],
 },
 "h:british-raj": {"alias": "c:IND", "name": "British Raj", "official": "British India", "level": "Former colonial state"},
 "c:JPN": {
  "records": [
   {"from": "1870-02-27", "to": "1999-08-13", "file": "Flag of Japan (1870–1999).svg", "title": "Hinomaru (merchant/national flag)", "note": "Proclamation No. 57 of 1870 made the Hinomaru the flag for merchant ships; it was used as the de facto national flag.", "source": W("Flag_of_Japan")},
   {"from": "1999-08-13", "to": None, "local": "jp", "title": "Nisshōki / Hinomaru", "note": "The Act on National Flag and Anthem (1999) made the Hinomaru the official national flag and set its proportions at 2:3.", "source": W("Flag_of_Japan")},
  ],
  "symbolism": [{"element": "Red disc", "meaning": "The sun; Japan is known as the 'Land of the Rising Sun'.", "source": W("Flag_of_Japan")}],
  "related": ["c:BGD", "c:PLW", "c:KOR"],
 },
 "c:USA": {
  "records": [
   {"from": "1877-07-04", "to": "1890-07-04", "file": "Flag of the United States (1877-1890).svg", "title": "38-star flag", "note": "38 stars after Colorado's admission.", "source": W("Flags_of_the_United_States")},
   {"from": "1896-07-04", "to": "1908-07-04", "file": "Flag of the United States (1896-1908).svg", "title": "45-star flag", "note": "45 stars after Utah's admission.", "source": W("Flags_of_the_United_States")},
   {"from": "1908-07-04", "to": "1912-07-04", "file": "Flag of the United States (1908-1912).svg", "title": "46-star flag", "note": "46 stars after Oklahoma's admission.", "source": W("Flags_of_the_United_States")},
   {"from": "1912-07-04", "to": "1959-07-04", "file": "Flag of the United States (1912-1959).svg", "title": "48-star flag", "note": "48 stars after New Mexico and Arizona joined. This was the longest-used version until the 50-star flag.", "source": W("Flags_of_the_United_States")},
   {"from": "1959-07-04", "to": "1960-07-04", "file": "Flag of the United States (1959-1960).svg", "title": "49-star flag", "note": "49 stars after Alaska's admission.", "source": W("Flags_of_the_United_States")},
   {"from": "1960-07-04", "to": None, "local": "us", "title": "50-star flag", "note": "50 stars after Hawaii's admission; the current flag since 4 July 1960.", "source": W("Flag_of_the_United_States")},
  ],
  "symbolism": [
   {"element": "13 stripes", "meaning": "The thirteen British colonies that declared independence.", "source": W("Flag_of_the_United_States")},
   {"element": "50 stars", "meaning": "The 50 states of the Union.", "source": W("Flag_of_the_United_States")},
  ],
  "related": ["c:LBR", "c:MYS", "c:GBR"],
 },
 "c:GBR": {
  "records": [{"from": "1801-01-01", "to": None, "local": "gb", "title": "Union Flag", "note": "The current Union Flag dates from the union of Great Britain and Ireland on 1 January 1801, when the Saint Patrick's saltire was added.", "source": W("Union_Jack")}],
  "symbolism": [{"element": "Crosses", "meaning": "The crosses of Saint George (England), Saint Andrew (Scotland) and Saint Patrick (Ireland).", "source": W("Union_Jack")}],
  "related": ["c:AUS", "c:NZL", "c:FJI", "c:TUV"],
 },
 "h:russian-empire": {
  "name": "Russian Empire", "official": "Russian Empire", "level": "Former country",
  "records": [
   {"from": "1858", "to": "1896", "file": "Flag of the Russian Empire (black-yellow-white).svg", "title": "Black-yellow-white imperial flag", "note": "Introduced under Alexander II in 1858 as the flag for official occasions.", "source": W("Flag_of_Russia")},
   {"from": "1896", "to": "1917", "file": "Flag of Russia.svg", "title": "White-blue-red tricolour", "note": "Officially affirmed as the national flag in 1896.", "source": W("Flag_of_Russia")},
  ],
  "related": ["c:RUS", "h:ussr"],
 },
 "h:ussr": {
  "name": "Soviet Union", "official": "Union of Soviet Socialist Republics", "level": "Former country",
  "records": [{"from": "1923-11-12", "to": "1991-12-26", "file": "Flag of the Soviet Union.svg", "title": "Red flag with hammer and sickle", "note": "Used from 1923 (with minor changes in 1955) until the USSR was dissolved in December 1991.", "source": W("Flag_of_the_Soviet_Union")}],
  "symbolism": [{"element": "Hammer and sickle", "meaning": "The unity of industrial workers and peasants.", "source": W("Flag_of_the_Soviet_Union")}, {"element": "Red star", "meaning": "The Communist Party.", "source": W("Flag_of_the_Soviet_Union")}],
  "related": ["c:RUS", "h:russian-empire", "c:CHN"],
 },
 "c:RUS": {
  "records": [{"from": "1991-08-22", "to": None, "local": "ru", "title": "White-blue-red tricolour", "note": "Restored as the state flag on 22 August 1991 and confirmed by decree in 1993.", "source": W("Flag_of_Russia")}],
  "related": ["h:russian-empire", "h:ussr", "c:SVN", "c:SVK", "c:SRB"],
 },
 "h:qing": {
  "name": "Qing dynasty", "official": "Great Qing", "level": "Former country",
  "related": ["c:CHN"],
 },
 "c:CHN": {
  "records": [
   {"from": "1912", "to": "1928", "file": "Flag of China (1912–1928).svg", "title": "Five-Coloured Flag (Republic of China, Beiyang)", "note": "Flag of the Beiyang government of the Republic of China.", "source": W("Flag_of_the_Republic_of_China")},
   {"from": "1928-12-17", "to": "1949-10-01", "file": "Flag of the Republic of China.svg", "title": "Blue Sky, White Sun, and a Wholly Red Earth", "note": "National flag of the Republic of China on the mainland until 1949.", "source": W("Flag_of_the_Republic_of_China")},
   {"from": "1949-10-01", "to": None, "local": "cn", "title": "Five-starred Red Flag", "note": "First raised on 1 October 1949 at the founding of the People's Republic of China.", "source": W("Flag_of_China")},
  ],
  "symbolism": [{"element": "Red", "meaning": "The communist revolution.", "source": W("Flag_of_China")}, {"element": "Stars", "meaning": "The large star is the Communist Party; the four smaller stars are the social classes described by Mao Zedong.", "source": W("Flag_of_China")}],
  "related": ["h:qing", "c:TWN", "h:ussr", "c:VNM"],
 },
 "c:TWN": {
  "records": [{"from": "1945-10-25", "to": None, "local": "tw", "title": "Flag of the Republic of China", "note": "Flown in Taiwan since Japanese rule ended in 1945. The ROC government moved there in 1949.", "source": W("Flag_of_the_Republic_of_China")}],
  "related": ["c:CHN"],
 },
 "c:ITA": {
  "records": [
   {"from": "1861-03-17", "to": "1946-06-19", "file": "Flag of Italy (1861–1946).svg", "title": "Tricolour with the Savoy coat of arms", "note": "Flag of the Kingdom of Italy.", "source": W("Flag_of_Italy")},
   {"from": "1946-06-19", "to": None, "local": "it", "title": "Il Tricolore", "note": "The plain tricolour was adopted after the 1946 referendum that abolished the monarchy, and confirmed by Article 12 of the 1948 Constitution.", "source": W("Flag_of_Italy")},
  ],
  "related": ["c:FRA", "c:MEX", "c:IRL"],
 },
 "c:ZAF": {
  "records": [
   {"from": "1928-05-31", "to": "1994-04-27", "file": "Flag of South Africa (1928–1994).svg", "title": "Oranje-blanje-blou", "note": "National flag of the Union and later Republic of South Africa until 1994.", "source": W("Flag_of_South_Africa")},
   {"from": "1994-04-27", "to": None, "local": "za", "title": "Flag of South Africa", "note": "Adopted on 27 April 1994, the day of the first fully democratic general election.", "source": W("Flag_of_South_Africa")},
  ],
  "symbolism": [{"element": "Colours and Y shape", "meaning": "No official symbolism has been assigned. The converging Y is popularly read as diverse elements coming together in unity.", "source": W("Flag_of_South_Africa")}],
  "related": ["h:orange-free-state", "h:transvaal"],
 },
 "c:CAN": {
  "records": [
   {"from": "1921", "to": "1957", "file": "Canadian Red Ensign (1921–1957).svg", "title": "Canadian Red Ensign", "note": "Used as a de facto national flag. The Royal Union Flag remained the official national flag.", "source": W("Canadian_Red_Ensign")},
   {"from": "1957", "to": "1965-02-15", "file": "Canadian Red Ensign (1957–1965).svg", "title": "Canadian Red Ensign (1957 version)", "note": "Updated version with the arms' maple leaves in red.", "source": W("Canadian_Red_Ensign")},
   {"from": "1965-02-15", "to": None, "local": "ca", "title": "Maple Leaf", "note": "Proclaimed on 15 February 1965 after the 'Great Flag Debate'.", "source": W("Flag_of_Canada")},
  ],
  "symbolism": [{"element": "Maple leaf", "meaning": "A long-standing emblem of Canada.", "source": W("Flag_of_Canada")}, {"element": "Red and white", "meaning": "Canada's official national colours since 1921.", "source": W("Flag_of_Canada")}],
  "related": ["c:GBR", "c:PER"],
 },
 "c:BRA": {
  "records": [
   {"from": "1889-11-19", "to": "1960", "file": "Flag of Brazil (1889–1960).svg", "title": "Republican flag (21 stars)", "note": "Adopted four days after the Republic was proclaimed.", "source": W("Flag_of_Brazil")},
   {"from": "1960", "to": "1968", "file": "Flag of Brazil (1960–1968).svg", "title": "22 stars", "note": "A star was added for the new State of Guanabara.", "source": W("Flag_of_Brazil")},
   {"from": "1968", "to": "1992-05-11", "file": "Flag of Brazil (1968–1992).svg", "title": "23 stars", "note": "Stars updated to match the federative units of the time.", "source": W("Flag_of_Brazil")},
   {"from": "1992-05-11", "to": None, "local": "br", "title": "Auriverde (27 stars)", "note": "The current 27-star version, set by Law 8.421 of 11 May 1992.", "source": W("Flag_of_Brazil")},
  ],
  "symbolism": [{"element": "Starry globe", "meaning": "The sky over Rio de Janeiro on the morning of 15 November 1889. Each star stands for a federative unit.", "source": W("Flag_of_Brazil")}, {"element": "Motto 'Ordem e Progresso'", "meaning": "'Order and Progress', inspired by Auguste Comte's positivism.", "source": W("Flag_of_Brazil")}],
  "related": ["c:PRT"],
 },
 "h:ottoman": {
  "name": "Ottoman Empire", "official": "Sublime Ottoman State", "level": "Former country",
  "records": [{"from": "1844", "to": "1922-11-01", "file": "Flag of the Ottoman Empire (1844–1922).svg", "title": "Ottoman flag", "note": "Red flag with white crescent and star, adopted in the Tanzimat era (1844).", "source": W("Flags_of_the_Ottoman_Empire")}],
  "related": ["c:TUR"],
 },
 "c:TUR": {
  "records": [{"from": "1923-10-29", "to": None, "local": "tr", "title": "Ay Yıldız", "note": "The republic kept the late-Ottoman design. The Turkish Flag Law of 1936 standardised its proportions.", "source": W("Flag_of_Turkey")}],
  "related": ["h:ottoman", "c:TUN"],
 },
 "h:austria-hungary": {
  "name": "Austria-Hungary", "official": "Austro-Hungarian Monarchy", "level": "Former country",
  "records": [{"from": "1869", "to": "1918-10-31", "file": "Flag of Austria-Hungary (1869-1918).svg", "title": "Civil ensign of Austria-Hungary", "note": "Austria-Hungary had no single common national flag. This civil ensign (1869–1918) is shown as its representative flag.", "source": W("Flag_of_Austria-Hungary")}],
  "related": ["c:AUT", "c:HUN"],
 },
 "c:AUT": {
  "records": [
   {"from": "1918-10-31", "to": "1938-03-13", "local": "at", "title": "Red-white-red (First Republic)", "note": "Adopted by the First Republic. Not in use after the Anschluss of March 1938.", "source": W("Flag_of_Austria")},
   {"from": "1938-03-13", "to": "1945-05-01", "none": True, "title": "No Austrian flag (annexed)", "note": "Austria was annexed into Nazi Germany.", "source": W("Flag_of_Austria")},
   {"from": "1945-05-01", "to": None, "local": "at", "title": "Red-white-red", "note": "Restored in 1945.", "source": W("Flag_of_Austria")},
  ],
  "related": ["h:austria-hungary", "c:LVA", "c:LBN"],
 },
 "h:yugoslavia": {
  "name": "Yugoslavia", "official": "Yugoslavia", "level": "Former country",
  "records": [
   {"from": "1918-12-01", "to": "1941-04-17", "file": "Flag of the Kingdom of Yugoslavia.svg", "title": "Blue-white-red (Kingdom)", "note": "Flag of the Kingdom of Serbs, Croats and Slovenes, later the Kingdom of Yugoslavia.", "source": W("Flag_of_Yugoslavia")},
   {"from": "1946-01-31", "to": "1992-04-27", "file": "Flag of Yugoslavia (1946-1992).svg", "title": "Tricolour with red star (Socialist Yugoslavia)", "note": "Flag of the socialist federation until it broke up in 1992.", "source": W("Flag_of_Yugoslavia")},
  ],
  "related": ["c:SRB", "c:HRV", "c:SVN", "c:BIH", "c:MKD", "c:MNE"],
 },
 "h:czechoslovakia": {
  "name": "Czechoslovakia", "official": "Czechoslovakia", "level": "Former country",
  "records": [
   {"from": "1920-03-30", "to": "1939-03-15", "file": "Flag of the Czech Republic.svg", "title": "Czechoslovak flag", "note": "Adopted in 1920.", "source": W("Flag_of_the_Czech_Republic")},
   {"from": "1945-05-09", "to": "1993-01-01", "file": "Flag of the Czech Republic.svg", "title": "Czechoslovak flag (restored)", "note": "Restored after World War II and used until the federation was dissolved. The Czech Republic kept it.", "source": W("Flag_of_the_Czech_Republic")},
  ],
  "related": ["c:CZE", "c:SVK"],
 },
 "c:CZE": {"records": [{"from": "1993-01-01", "to": None, "local": "cz", "title": "Flag of the Czech Republic", "note": "The former Czechoslovak flag, kept by the Czech Republic.", "source": W("Flag_of_the_Czech_Republic")}], "related": ["h:czechoslovakia"]},
 "c:POL": {"records": [{"from": "1919-08-01", "to": None, "local": "pl", "title": "White-red", "note": "The white-red flag was formally adopted on 1 August 1919.", "source": W("Flag_of_Poland")}], "related": ["c:IDN", "c:MCO"]},
 "h:orange-free-state": {"name": "Orange Free State", "official": "Orange Free State", "level": "Former country", "records": [{"from": "1857", "to": "1902-05-31", "file": "Flag of the Orange Free State.svg", "title": "Flag of the Orange Free State", "note": "Used until the state was annexed by Britain after the Second Boer War.", "source": W("Flag_of_the_Orange_Free_State")}], "related": ["c:ZAF", "h:transvaal"]},
 "h:transvaal": {"name": "South African Republic (Transvaal)", "official": "Zuid-Afrikaansche Republiek", "level": "Former country", "records": [{"from": "1858", "to": "1902-05-31", "file": "Flag of Transvaal.svg", "title": "Vierkleur", "note": "Flag of the South African Republic until 1902.", "source": W("Flag_of_the_South_African_Republic")}], "related": ["c:ZAF", "h:orange-free-state"]},
 "h:hawaii": {"name": "Kingdom of Hawaii", "official": "Kingdom of Hawaiʻi", "level": "Former country", "records": [{"from": "1845", "to": "1893-01-17", "file": "Flag of Hawaii.svg", "title": "Flag of the Kingdom of Hawaii", "note": "Used by the Kingdom until its overthrow in 1893. The same design is today's state flag of Hawaii.", "source": W("Flag_of_Hawaii")}], "related": ["c:USA", "c:GBR"]},
 "h:manchukuo": {"name": "Manchukuo", "official": "Manchukuo", "level": "Former puppet state", "records": [{"from": "1932", "to": "1945-08-18", "file": "Flag of Manchukuo.svg", "title": "Flag of Manchukuo", "note": "Flag of the Japanese puppet state in Manchuria, 1932–1945.", "source": W("Flag_of_Manchukuo")}], "related": ["c:JPN", "c:CHN"]},
 "c:MMR": {
  "records": [
   {"from": "1948-01-04", "to": "1974-01-03", "file": "Flag of Burma (1948–1974).svg", "title": "Union of Burma flag", "note": "Flag adopted at independence.", "source": W("Flag_of_Myanmar")},
   {"from": "1974-01-03", "to": "2010-10-21", "file": "Flag of Myanmar (1974–2010).svg", "title": "Socialist-era flag", "note": "Introduced with the 1974 constitution.", "source": W("Flag_of_Myanmar")},
   {"from": "2010-10-21", "to": None, "local": "mm", "title": "Flag of Myanmar", "note": "Introduced on 21 October 2010 under the 2008 constitution.", "source": W("Flag_of_Myanmar")},
  ]},
 "c:COD": {
  "records": [
   {"from": "1971-11-21", "to": "1997-05-17", "file": "Flag of Zaire.svg", "title": "Flag of Zaire", "note": "Used while the country was named Zaire under Mobutu.", "source": W("Flag_of_the_Democratic_Republic_of_the_Congo")},
   {"from": "1997-05-17", "to": "2006-02-18", "file": "Flag of the Democratic Republic of the Congo (1997–2006).svg", "title": "1997–2006 flag", "note": "Adopted after Mobutu was overthrown.", "source": W("Flag_of_the_Democratic_Republic_of_the_Congo")},
   {"from": "2006-02-18", "to": None, "local": "cd", "title": "Flag of the DR Congo", "note": "Adopted with the 2006 constitution.", "source": W("Flag_of_the_Democratic_Republic_of_the_Congo")},
  ]},
 "c:LBY": {
  "records": [
   {"from": "1951-12-24", "to": "1969-09-01", "file": "Flag of Libya (1951–1969).svg", "title": "Flag of the Kingdom of Libya", "note": "Adopted at independence.", "source": W("Flag_of_Libya")},
   {"from": "1969-09-01", "to": "1972-01-01", "file": "Flag of Libya (1969–1972).svg", "title": "Pan-Arab tricolour", "note": "Adopted after the 1969 coup.", "source": W("Flag_of_Libya")},
   {"from": "1972-01-01", "to": "1977-11-11", "file": "Flag of Libya (1972–1977).svg", "title": "Federation of Arab Republics flag", "note": "Used as a member of the Federation of Arab Republics.", "source": W("Flag_of_Libya")},
   {"from": "1977-11-11", "to": "2011", "file": "Flag of Libya (1977–2011).svg", "title": "Plain green flag", "note": "A plain green field, used under Muammar Gaddafi.", "source": W("Flag_of_Libya")},
   {"from": "2011", "to": None, "local": "ly", "title": "Flag of Libya", "note": "The 1951 flag, readopted by the National Transitional Council in 2011.", "source": W("Flag_of_Libya")},
  ]},
 "c:MEX": {
  "records": [
   {"from": "1893", "to": "1916", "file": "Flag of Mexico (1893–1916).svg", "title": "Porfiriato-era flag", "note": "Version with the eagle shown frontally.", "source": W("Flag_of_Mexico")},
   {"from": "1916", "to": "1934", "file": "Flag of Mexico (1916–1934).svg", "title": "1916 flag", "note": "Carranza decree restoring a side-facing eagle.", "source": W("Flag_of_Mexico")},
   {"from": "1968-09-16", "to": None, "local": "mx", "title": "Flag of Mexico", "note": "Current design, adopted in 1968 and confirmed by law in 1984.", "source": W("Flag_of_Mexico")},
  ],
  "symbolism": [{"element": "Eagle on a cactus devouring a snake", "meaning": "The Aztec legend of the founding of Tenochtitlan.", "source": W("Flag_of_Mexico")}],
  "related": ["c:ITA"],
 },
 "c:ESP": {
  "records": [
   {"from": "1875", "to": "1931-04-14", "file": "Flag of Spain (1785–1873, 1875–1931).svg", "title": "Red-yellow-red (monarchy)", "note": "Monarchy-era flag.", "source": W("Flag_of_Spain")},
   {"from": "1931-04-14", "to": "1939-04-01", "file": "Flag of the Second Spanish Republic.svg", "title": "Republican tricolour", "note": "Flag of the Second Spanish Republic.", "source": W("Flag_of_Spain")},
   {"from": "1939-04-01", "to": "1945-10-11", "file": "Flag of Spain (1938–1945).svg", "title": "Francoist flag (1938–1945)", "note": "Flag of the Francoist state.", "source": W("Flag_of_Spain")},
   {"from": "1945-10-11", "to": "1977-01-21", "file": "Flag of Spain (1945–1977).svg", "title": "Francoist flag (1945–1977)", "note": "Revised Francoist flag.", "source": W("Flag_of_Spain")},
   {"from": "1977-01-21", "to": "1981-12-05", "file": "Flag of Spain (1977–1981).svg", "title": "Transition-era flag", "note": "Used during the transition to democracy.", "source": W("Flag_of_Spain")},
   {"from": "1981-12-05", "to": None, "local": "es", "title": "Flag of Spain", "note": "Current flag with the 1981 coat of arms.", "source": W("Flag_of_Spain")},
  ]},
 "c:EGY": {
  "records": [
   {"from": "1922", "to": "1953", "file": "Flag of Egypt (1922–1953).svg", "title": "Flag of the Kingdom of Egypt", "note": "Green flag with crescent and three stars.", "source": W("Flag_of_Egypt")},
   {"from": "1984-10-04", "to": None, "local": "eg", "title": "Flag of Egypt", "note": "Current version with the Eagle of Saladin, adopted in 1984.", "source": W("Flag_of_Egypt")},
  ]},
 "c:PAK": {"records": [{"from": "1947-08-11", "to": None, "local": "pk", "title": "Flag of Pakistan", "note": "Adopted by the Constituent Assembly on 11 August 1947.", "source": W("Flag_of_Pakistan")}]},
 "c:BGD": {"records": [{"from": "1972-01-17", "to": None, "local": "bd", "title": "Flag of Bangladesh", "note": "Officially adopted on 17 January 1972.", "source": W("Flag_of_Bangladesh")}], "related": ["c:JPN", "c:PLW"]},
 "c:IDN": {"records": [{"from": "1945-08-17", "to": None, "local": "id", "title": "Sang Saka Merah-Putih", "note": "First raised at the proclamation of independence on 17 August 1945.", "source": W("Flag_of_Indonesia")}], "related": ["c:MCO", "c:POL"]},
 "c:ISR": {"records": [{"from": "1948-10-28", "to": None, "local": "il", "title": "Flag of Israel", "note": "Adopted on 28 October 1948.", "source": W("Flag_of_Israel")}]},
 "c:AUS": {"records": [{"from": "1908", "to": None, "local": "au", "title": "Australian National Flag", "note": "The seven-pointed Commonwealth Star dates from 1908. The Flags Act 1953 gave the flag its legal status. Earlier versions from 1901 differed slightly and are not shown.", "source": W("Flag_of_Australia")}], "related": ["c:NZL", "c:GBR"]},
 "c:NZL": {"records": [{"from": "1902-06-12", "to": None, "local": "nz", "title": "Flag of New Zealand", "note": "Made official by the New Zealand Ensign Act of 1902.", "source": W("Flag_of_New_Zealand")}], "related": ["c:AUS", "c:GBR"]},
 "c:THA": {"records": [{"from": "1917-09-28", "to": None, "local": "th", "title": "Thong Trairong", "note": "The tricolour was adopted on 28 September 1917.", "source": W("Flag_of_Thailand")}]},
 "c:ATA": {"records": [{"from": None, "to": None, "none": True, "title": "No official flag", "note": "Antarctica has no official flag. Designs such as Graham Bartram's 'True South' and Whitney Smith's proposal are unofficial; Antarctic Treaty bodies have not adopted a flag.", "source": W("Flags_of_Antarctica")}]},
 "h:allied-germany": {"alias": "c:DEU", "name": "Allied-occupied Germany", "official": "Germany under Allied occupation", "level": "Occupation zone"},
}

# Indian states: official status override. Sources: Wikipedia — "List of Indian state flags".
INDIA_NOTE = ("Indian states and union territories have no officially adopted state flags; the national flag is used. "
              "Some state governments use banners showing their emblem, but these are not state flags. "
              "Karnataka proposed a state flag in 2018, but it was not adopted.")
INDIA_SOURCE = W("List_of_Indian_state_flags")
JK = {"from": "1952-06-07", "to": "2019-08-05", "file": "Flag of Jammu and Kashmir (1952-2019).svg", "title": "Flag of Jammu and Kashmir (state)",
      "note": "The State of Jammu and Kashmir had an official state flag under Article 370. It was discontinued in 2019, when the state was reorganised into union territories.",
      "source": W("Flag_of_Jammu_and_Kashmir")}

# Map historical-basemaps NAME -> entity key. Names not listed fall back to a modern
# country match (by name) when one exists; anything else is shown without a flag.
HIST_MAP = {
 "USSR": "h:ussr", "Russian Empire": "h:russian-empire", "Russia": "c:RUS", "Ottoman Empire": "h:ottoman", "Ottoman Sultanate": "h:ottoman",
 "Austria Hungary": "h:austria-hungary", "Austro-Hungarian Empire": "h:austria-hungary", "Yugoslavia": "h:yugoslavia",
 "Czechoslovakia": "h:czechoslovakia", "East Germany": "h:gdr", "West Germany": "c:DEU", "German Empire": "c:DEU", "Germany": "c:DEU",
 "Germany (France)": "h:allied-germany", "Germany (Soviet)": "h:allied-germany", "Germany (UK)": "h:allied-germany", "Germany (USA)": "h:allied-germany",
 "British Raj": "h:british-raj", "Manchu Empire": "h:qing", "Manchuria": "h:manchukuo", "Empire of Japan": "c:JPN", "Imperial Japan": "c:JPN",
 "Japan": "c:JPN", "Kingdom of Italy": "c:ITA", "Union of South Africa": "c:ZAF", "United Kingdom of Great Britain and Ireland": "c:GBR",
 "United States of America": "c:USA", "Kingdom of Brazil": "c:BRA", "Kingdom of Hawaii": "h:hawaii", "Orange Free State": "h:orange-free-state",
 "Transvaal": "h:transvaal", "Republic of Turkey": "c:TUR", "Turkey": "c:TUR", "Persia": "c:IRN", "Siam": "c:THA", "Rattanakosin Kingdom": "c:THA",
 "Burma": "c:MMR", "Ceylon": "c:LKA", "Zaire": "c:COD", "Byelarus": "c:BLR", "Swaziland": "c:SWZ", "Macedonia": "c:MKD",
 "Korea, Republic of": "c:KOR", "Korea, Democratic People's Republic of": "c:PRK", "Tanzania, United Republic of": "c:TZA", "Gambia, The": "c:GMB",
 "Ivory Coast": "c:CIV", "Czech Republic": "c:CZE", "Laos": "c:LAO", "Vietnam": "c:VNM", "Syria": "c:SYR", "Iran": "c:IRN", "Bolivia": "c:BOL",
 "Venezuela": "c:VEN", "Moldova": "c:MDA", "Brunei": "c:BRN", "Trinidad": "c:TTO", "Congo": "c:COG", "Taiwan": "c:TWN", "China": "c:CHN",
 "Bosnia and Herzegovina": "c:BIH", "United States": "c:USA", "United Kingdom": "c:GBR",
}
