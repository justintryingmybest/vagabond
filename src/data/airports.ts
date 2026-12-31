/**
 * Airports with scheduled service, for placing a traveler's own flight on the map.
 * Generated from OurAirports (public domain, https://ourairports.com/data/),
 * large airports only: IATA code | latitude | longitude | city | country.
 * Codes not listed here still work; the flight just borrows a nearby stop's spot.
 */
export const AIRPORT_ROWS = `
AAC|31.055|33.828|El Arish|Egypt
AAE|36.827|7.813|Annaba|Algeria
AAL|57.095|9.850|Aalborg|Denmark
AAN|24.262|55.609|Al Ain|United Arab Emirates
AAR|56.303|10.618|Aarhus|Denmark
ABA|53.740|91.385|Abakan|Russia
ABB|6.204|6.665|Asaba|Nigeria
ABD|30.368|48.230|Abadan|Iran
ABJ|5.261|-3.926|Abidjan|Côte d'Ivoire
ABQ|35.040|-106.609|Albuquerque|United States
ABV|9.007|7.263|Abuja|Nigeria
ABZ|57.202|-2.198|Aberdeen|United Kingdom
ACA|16.757|-99.753|Acapulco|Mexico
ACC|5.605|-0.167|Accra|Ghana
ACE|28.945|-13.605|San Bartolomé|Spain
ADB|38.292|27.157|Gaziemir|Turkey
ADD|8.978|38.799|Addis Ababa|Ethiopia
ADE|12.830|45.030|Aden|Yemen
ADJ|31.973|35.992|Amman|Jordan
ADL|-34.948|138.533|Adelaide|Australia
ADZ|12.584|-81.711|San Andrés|Colombia
AEP|-34.559|-58.416|Buenos Aires|Argentina
AER|43.450|39.957|Sochi|Russia
AES|62.560|6.111|Ålesund|Norway
AEY|65.657|-18.072|Akureyri|Iceland
AGA|30.322|-9.412|Agadir (Temsia)|Morocco
AGP|36.678|-4.500|Málaga|Spain
AGT|-25.456|-54.844|Ciudad del Este|Paraguay
AGU|21.700|-102.318|Aguascalientes|Mexico
AHB|18.240|42.657|Abha|Saudi Arabia
AJF|29.783|40.101|Al-Jawf|Saudi Arabia
AKL|-37.012|174.786|Auckland|New Zealand
AKX|50.248|57.204|Aktobe|Kazakhstan
ALA|43.354|77.043|Almaty|Kazakhstan
ALB|42.748|-73.802|Albany|United States
ALC|38.282|-0.558|Alicante|Spain
ALG|36.694|3.215|Algiers|Algeria
ALP|36.181|37.227|Aleppo|Syria
AMD|23.077|72.635|Ahmedabad|India
AMM|31.723|35.993|Amman|Jordan
AMQ|-3.710|128.089|Ambon|Indonesia
AMS|52.309|4.764|Amsterdam|Netherlands
ANC|61.179|-149.993|Anchorage|United States
ANF|-23.445|-70.445|Antofagasta|Chile
ANU|17.137|-61.793|Osbourn|Antigua and Barbuda
AOE|39.812|30.519|Eskişehir|Turkey
AOJ|40.734|140.689|Aomori|Japan
APL|-15.106|39.282|Nampula|Mozambique
APW|-13.830|-172.008|Apia|Samoa
AQI|28.336|46.127|Qaisumah|Saudi Arabia
AQJ|29.612|35.018|Aqaba|Jordan
AQP|-16.341|-71.569|Arequipa|Peru
ARN|59.648|17.929|Stockholm|Sweden
ASB|37.987|58.361|Ashgabat|Turkmenistan
ASF|46.283|48.011|Astrakhan|Russia
ASR|38.770|35.495|Kayseri|Turkey
ASU|-25.240|-57.519|Asunción|Paraguay
ASW|23.961|32.820|Aswan|Egypt
ATH|37.936|23.945|Spata-Artemida|Greece
ATL|33.637|-84.428|Atlanta|United States
ATQ|31.710|74.797|Amritsar|India
ATZ|27.046|31.013|Asyut|Egypt
AUA|12.501|-70.014|Oranjestad|Aruba
AUH|24.441|54.649|Abu Dhabi|United Arab Emirates
AUS|30.198|-97.662|Austin|United States
AVV|-38.040|144.467|Geelong/Melbourne|Australia
AWA|7.101|38.396|Hawassa|Ethiopia
AWZ|31.336|48.764|Ahvaz|Iran
AYT|36.899|30.801|Antalya|Turkey
BAH|26.267|50.638|Manama|Bahrain
BAQ|10.890|-74.781|Barranquilla|Colombia
BAV|40.560|109.997|Baotou|China
BAX|53.361|83.540|Barnaul|Russia
BBI|20.251|85.815|Bhubaneswar|India
BBK|-17.832|25.166|Kasane|Botswana
BBU|44.503|26.103|Bucharest|Romania
BCD|10.776|123.019|Bacolod City|Philippines
BCM|46.522|26.910|Bacău|Romania
BCN|41.297|2.078|Barcelona|Spain
BCU|10.483|9.744|Bauchi|Nigeria
BDA|32.364|-64.678|Hamilton|Bermuda
BDJ|-3.440|114.761|Banjarbaru|Indonesia
BDL|41.939|-72.688|Hartford|United States
BDQ|22.336|73.226|Vadodara|India
BDS|40.658|17.947|Brindisi|Italy
BEG|44.818|20.309|Belgrade|Serbia
BEL|-1.379|-48.476|Belém|Brazil
BEM|32.402|-6.316|Oulad Yaich|Morocco
BEN|32.097|20.270|Benina|Libya
BER|52.362|13.502|Berlin|Germany
BES|48.448|-4.419|Brest|France
BEW|-19.796|34.908|Beira|Mozambique
BEY|33.820|35.487|Beirut|Lebanon
BFN|-29.093|26.302|Bloemfontein|South Africa
BFS|54.658|-6.216|Belfast|United Kingdom
BGF|4.398|18.519|Bangui|Central African Republic
BGI|13.075|-59.491|Bridgetown|Barbados
BGO|60.293|5.218|Bergen|Norway
BGW|33.263|44.235|Baghdad|Iraq
BGY|45.669|9.709|Orio al Serio (BG)|Italy
BHK|39.775|64.482|Bukhara|Uzbekistan
BHM|33.563|-86.751|Birmingham|United States
BHO|23.288|77.337|Bhopal|India
BHX|52.454|-1.748|Birmingham, West Midlands|United Kingdom
BIA|42.553|9.484|Bastia|France
BIO|43.301|-2.911|Bilbao|Spain
BJA|36.713|5.070|Béjaïa|Algeria
BJL|13.338|-16.652|Banjul (Yundum)|Gambia
BJM|-3.324|29.319|Bujumbura|Burundi
BJV|37.249|27.664|Bodrum|Turkey
BJX|20.993|-101.480|Silao|Mexico
BKI|5.933|116.049|Kota Kinabalu|Malaysia
BKK|13.681|100.747|Bangkok|Thailand
BKO|12.534|-7.950|Bamako|Mali
BLA|10.111|-64.692|Barcelona|Venezuela
BLJ|35.752|6.309|Batna|Algeria
BLL|55.740|9.157|Billund|Denmark
BLQ|44.535|11.289|Bologna|Italy
BLR|13.198|77.706|Bengaluru|India
BLZ|-15.677|34.972|Blantyre|Malawi
BME|-17.949|122.228|Broome|Australia
BNA|36.124|-86.678|Nashville|United States
BND|27.218|56.378|Bandar Abbas|Iran
BNE|-27.384|153.117|Brisbane|Australia
BNX|44.941|17.298|Mahovljani|Bosnia and Herzegovina
BOD|44.829|-0.715|Bordeaux|France
BOG|4.702|-74.147|Bogota|Colombia
BOI|43.564|-116.223|Boise|United States
BOJ|42.570|27.515|Burgas|Bulgaria
BOM|19.089|72.868|Mumbai|India
BON|12.131|-68.269|Kralendijk|Caribbean Netherlands
BOO|67.269|14.365|Bodø|Norway
BOS|42.362|-71.008|Boston|United States
BOY|11.160|-4.331|Bobo Dioulasso|Burkina Faso
BPN|-1.268|116.895|Balikpapan|Indonesia
BPS|-16.438|-39.081|Porto Seguro|Brazil
BQT|52.108|23.897|Brest|Belarus
BRC|-41.151|-71.158|San Carlos de Bariloche|Argentina
BRE|53.047|8.789|Bremen|Germany
BRI|41.139|16.761|Bari|Italy
BRM|10.043|-69.359|Barquisimeto|Venezuela
BRS|51.382|-2.716|Bristol|United Kingdom
BRU|50.901|4.484|Zaventem|Belgium
BSA|11.275|49.139|Bosaso|Somalia
BSB|-15.869|-47.921|Brasília|Brazil
BSG|1.905|9.806|Bata|Equatorial Guinea
BSK|34.793|5.739|Biskra|Algeria
BSL|47.601|7.521|Bâle / Mulhouse|France
BSR|30.549|47.662|Basra|Iraq
BSZ|43.061|74.478|Bishkek|Kyrgyzstan
BTH|1.121|104.119|Batam|Indonesia
BTJ|5.525|95.420|Banda Aceh|Indonesia
BTS|48.170|17.213|Bratislava|Slovakia
BUD|47.430|19.262|Budapest|Hungary
BUF|42.940|-78.732|Buffalo|United States
BUQ|-20.016|28.623|Bulawayo|Zimbabwe
BUR|34.203|-118.358|Burbank|United States
BUS|41.609|41.600|Batumi|Georgia
BVA|49.454|2.113|Beauvais|France
BVC|16.136|-22.889|Rabil|Cape Verde
BWA|27.505|83.410|Siddharthanagar (Bhairahawa)|Nepal
BWI|39.175|-76.668|Baltimore|United States
BWN|4.944|114.928|Bandar Seri Begawan|Brunei
BXY|45.622|63.211|Baikonur|Kazakhstan
BZE|17.540|-88.304|Belize City|Belize
BZV|-4.252|15.253|Brazzaville|Republic of the Congo
CAG|39.251|9.054|Cagliari|Italy
CAI|30.112|31.397|Cairo|Egypt
CAN|23.392|113.299|Guangzhou (Huadu)|China
CAP|19.726|-72.201|Cap Haitien|Haiti
CAY|4.820|-52.361|Matoury|French Guiana
CBB|-17.421|-66.177|Cochabamba|Bolivia
CCJ|11.136|75.955|Calicut|India
CCK|-12.192|96.834|West Island|Cocos (Keeling) Islands
CCP|-36.772|-73.063|Concepcion|Chile
CCS|10.602|-66.991|Maiquetía|Venezuela
CCU|22.654|88.448|Kolkata|India
CDG|49.009|2.554|Paris (Roissy-en-France, Val-d'Oise)|France
CEB|10.309|123.980|Cebu City/Lapu-Lapu City|Philippines
CEI|19.952|99.883|Chiang Rai|Thailand
CEK|55.303|61.505|Chelyabinsk|Russia
CFE|45.787|3.169|Clermont-Ferrand|France
CFK|36.217|1.341|Chlef|Algeria
CFU|39.601|19.912|Kerkyra (Corfu)|Greece
CGB|-15.653|-56.117|Cuiabá|Brazil
CGH|-23.628|-46.655|São Paulo|Brazil
CGK|-6.126|106.656|Jakarta|Indonesia
CGN|50.866|7.143|Köln (Cologne)|Germany
CGO|34.526|113.849|Zhengzhou|China
CGP|22.250|91.813|Chattogram (Chittagong)|Bangladesh
CGQ|43.996|125.685|Changchun|China
CGY|8.612|124.456|Laguindingan|Philippines
CHC|-43.489|172.532|Christchurch|New Zealand
CHQ|35.531|24.151|Souda|Greece
CHS|32.896|-80.038|Charleston|United States
CIA|41.799|12.595|Rome|Italy
CIT|42.365|69.476|Shymkent|Kazakhstan
CIX|-6.789|-79.828|Chiclayo|Peru
CJB|11.030|77.043|Coimbatore|India
CJJ|36.716|127.500|Cheongju|South Korea
CJS|31.637|-106.429|Ciudad Juárez|Mexico
CJU|33.512|126.493|Jeju City|South Korea
CKG|29.712|106.652|Chongqing|China
CKY|9.577|-13.612|Conakry|Guinea
CLE|41.412|-81.850|Cleveland|United States
CLJ|46.786|23.686|Cluj-Napoca|Romania
CLO|3.543|-76.382|Cali|Colombia
CLT|35.214|-80.943|Charlotte|United States
CMB|7.181|79.884|Colombo|Sri Lanka
CMH|39.998|-82.892|Columbus|United States
CMN|33.367|-7.590|Casablanca|Morocco
CMW|21.420|-77.848|Camaguey|Cuba
CND|44.362|28.488|Constanța|Romania
CNF|-19.636|-43.967|Belo Horizonte|Brazil
CNN|11.916|75.545|Kannur|India
CNS|-16.879|145.749|Cairns|Australia
CNX|18.767|98.963|Chiang Mai|Thailand
COK|10.151|76.401|Kochi|India
COO|6.357|2.384|Cotonou|Benin
COR|-31.312|-64.208|Cordoba|Argentina
COS|38.806|-104.701|Colorado Springs|United States
COV|36.891|35.071|Tarsus|Turkey
CPH|55.618|12.656|Copenhagen|Denmark
CPT|-33.974|18.604|Cape Town|South Africa
CRA|44.318|23.889|Craiova|Romania
CRD|-45.787|-67.463|Comodoro Rivadavia|Argentina
CRK|15.186|120.560|Mabalacat|Philippines
CRL|50.462|4.460|Charleroi|Belgium
CRZ|38.931|63.564|Türkmenabat|Turkmenistan
CSX|28.189|113.220|Changsha (Changsha)|China
CTA|37.467|15.066|Catania|Italy
CTG|10.442|-75.513|Cartagena|Colombia
CTS|42.775|141.690|Sapporo|Japan
CTU|30.558|103.946|Chengdu (Shuangliu)|China
CUL|24.765|-107.475|Culiacán|Mexico
CUN|21.041|-86.873|Cancún|Mexico
CUR|12.189|-68.960|Willemstad|Curaçao
CUU|28.703|-105.964|Chihuahua|Mexico
CUZ|-13.536|-71.939|Cusco|Peru
CVG|39.049|-84.668|Cincinnati / Covington|United States
CWB|-25.529|-49.176|Curitiba|Brazil
CWL|51.397|-3.343|Cardiff|United Kingdom
CXI|1.986|-157.350|Kiritimati|Kiribati
CXR|11.998|109.219|Nha Trang/nha Trang aiurportCam Ranh|Vietnam
CZL|36.276|6.620|Constantine|Algeria
CZM|20.515|-86.929|Cozumel|Mexico
DAC|23.843|90.398|Dhaka|Bangladesh
DAD|16.044|108.199|Da Nang|Vietnam
DAL|32.845|-96.848|Dallas|United States
DAM|33.411|36.516|Damascus|Syria
DAR|-6.873|39.207|Dar es Salaam|Tanzania
DAT|40.061|113.481|Datong|China
DBB|30.924|28.462|El Alamein|Egypt
DBV|42.562|18.266|Dubrovnik|Croatia
DCA|38.852|-77.038|Washington|United States
DEB|47.489|21.616|Debrecen|Hungary
DEL|28.556|77.095|New Delhi|India
DEN|39.860|-104.674|Denver|United States
DFW|32.897|-97.038|Dallas-Fort Worth|United States
DIL|-8.547|125.525|Dili|Timor-Leste
DIR|9.624|41.855|Dire Dawa|Ethiopia
DJE|33.875|10.777|Mellita|Tunisia
DJG|24.285|9.464|Djanet|Algeria
DJJ|-2.580|140.520|Sentani|Indonesia
DJT|26.683|-80.096|West Palm Beach|United States
DLA|4.006|9.719|Douala|Cameroon
DLC|38.966|121.538|Dalian (Ganjingzi)|China
DLM|36.713|28.793|Dalaman|Turkey
DMB|42.854|71.304|Taraz|Kazakhstan
DME|55.409|37.906|Moscow|Russia
DMK|13.913|100.607|Bangkok|Thailand
DMM|26.469|49.798|Ad Dammam|Saudi Arabia
DNH|40.162|94.813|Dunhuang|China
DOH|25.273|51.608|Doha|Qatar
DPS|-8.748|115.167|Kuta, Badung|Indonesia
DQM|19.502|57.634|Duqm|Oman
DRP|13.112|123.677|Legazpi|Philippines
DRS|51.134|13.768|Dresden|Germany
DRW|-12.415|130.882|Darwin|Australia
DSM|41.534|-93.657|Des Moines|United States
DSN|39.494|109.860|Ordos|China
DSS|14.671|-17.073|Dakar|Senegal
DSY|10.914|103.227|Ta Noun|Cambodia
DTM|51.518|7.612|Dortmund|Germany
DTW|42.214|-83.354|Detroit|United States
DUB|53.429|-6.262|Dublin|Ireland
DUR|-29.613|31.118|Durban|South Africa
DUS|51.290|6.767|Düsseldorf|Germany
DVO|7.126|125.646|Davao|Philippines
DWC|24.896|55.162|Dubai(Jebel Ali)|United Arab Emirates
DXB|25.250|55.371|Dubai|United Arab Emirates
DXN|28.180|77.612|Gautam Buddha Nagar|India
DYG|29.105|110.443|Zhangjiajie (Yongding)|China
DYU|38.544|68.823|Dushanbe|Tajikistan
DZA|-12.809|45.282|Dzaoudzi|Mayotte
DZN|47.709|67.738|Zhezkazgan|Kazakhstan
EBB|0.042|32.444|Entebbe|Uganda
EBL|36.236|43.947|Arbil|Iraq
ECN|35.153|33.507|Tymbou (Kirklar)|Cyprus
EDI|55.950|-3.372|Ingliston, Edinburgh|United Kingdom
EDL|0.404|35.239|Eldoret|Kenya
EDO|39.553|27.010|Edremit|Turkey
EFL|38.120|20.500|Kefallinia Island|Greece
EHU|30.341|115.039|Ezhou|China
EIN|51.450|5.375|Eindhoven|Netherlands
EIS|18.445|-64.542|Beef Island|British Virgin Islands
ELP|31.810|-106.376|El Paso|United States
ELQ|26.303|43.774|Qassim|Saudi Arabia
ELS|-33.036|27.826|East London|South Africa
EMA|52.831|-1.328|Nottingham, Leicestershire|United Kingdom
ENO|-27.228|-55.838|Encarnación|Paraguay
ENU|6.474|7.560|Enegu|Nigeria
ERF|50.978|10.961|Erfurt|Germany
ESB|40.128|32.995|Ankara|Turkey
ESM|0.979|-79.627|Tachina|Ecuador
ETM|29.727|35.014|Eilat|Israel
EUN|27.142|-13.225|El Aaiún|Western Sahara (disputed territory)
EVE|68.491|16.678|Evenes|Norway
EVN|40.149|44.398|Yerevan|Armenia
EWR|40.689|-74.171|Newark|United States
EZE|-34.822|-58.536|Buenos Aires (Ezeiza)|Argentina
FAE|62.063|-7.276|Vágar|Faroe Islands
FAO|37.016|-7.971|Faro|Portugal
FAT|36.776|-119.718|Fresno|United States
FBM|-11.591|27.531|Lubumbashi|Democratic Republic of the Congo
FCO|41.805|12.252|Rome|Italy
FDF|14.591|-61.003|Fort-de-France|Martinique
FDH|47.671|9.511|Friedrichshafen|Germany
FEZ|33.927|-4.978|Saïss|Morocco
FIH|-4.386|15.445|Kinshasa|Democratic Republic of the Congo
FJR|25.108|56.328|Fujairah|United Arab Emirates
FKB|48.779|8.081|Rheinmünster|Germany
FKI|0.482|25.338|Kisangani|Democratic Republic of the Congo
FLL|26.073|-80.153|Fort Lauderdale|United States
FLN|-27.670|-48.553|Florianópolis|Brazil
FLR|43.809|11.203|Firenze (FI)|Italy
FMM|47.988|10.238|Memmingen|Germany
FMO|52.134|7.688|Greven|Germany
FNA|8.616|-13.195|Freetown (Lungi-Town)|Sierra Leone
FNC|32.698|-16.775|Funchal|Portugal
FNJ|39.224|125.670|Pyongyang|North Korea
FOC|25.929|119.673|Fuzhou (Changle)|China
FOR|-3.776|-38.533|Fortaleza|Brazil
FPO|26.558|-78.696|Freeport|Bahamas
FRA|50.027|8.558|Frankfurt am Main|Germany
FRW|-21.159|27.469|Francistown|Botswana
FSC|41.502|9.097|Figari|France
FSZ|34.795|138.191|Makinohara / Shimada|Japan
FUE|28.453|-13.864|El Matorral|Spain
FUK|33.586|130.451|Fukuoka|Japan
GAN|-0.693|73.153|Gan|Maldives
GAU|26.107|91.585|Guwahati|India
GBE|-24.555|25.918|Gaborone|Botswana
GCM|19.293|-81.358|George Town|Cayman Islands
GDL|20.523|-103.310|Guadalajara|Mexico
GDN|54.378|18.466|Gdańsk|Poland
GEG|47.620|-117.534|Spokane|United States
GEO|6.499|-58.254|Georgetown|Guyana
GES|6.057|125.096|General Santos|Philippines
GHV|45.706|25.523|Brașov (Ghimbav)|Romania
GIB|36.152|-5.350|Gibraltar|Gibraltar
GIG|-22.810|-43.251|Rio De Janeiro|Brazil
GJL|36.794|5.874|Tahir|Algeria
GLA|55.872|-4.433|Glasgow|United Kingdom
GMP|37.558|126.791|Seoul|South Korea
GND|12.004|-61.785|Saint George's|Grenada
GNJ|40.739|46.320|Ganja|Azerbaijan
GNY|37.446|38.896|Şanlıurfa|Turkey
GOA|44.412|8.841|Genova (GE)|Italy
GOH|64.191|-51.679|Nuuk|Greenland
GOI|15.380|73.833|Vasco da Gama|India
GOJ|56.227|43.785|Nizhny Novgorod|Russia
GOM|-1.667|29.238|Goma|Democratic Republic of the Congo
GOT|57.663|12.280|Göteborg|Sweden
GOU|9.335|13.372|Garoua|Cameroon
GOX|15.744|73.861|Mopa|India
GRJ|-34.006|22.379|George|South Africa
GRO|41.905|2.762|Girona|Spain
GRQ|53.119|6.578|Groningen|Netherlands
GRR|42.881|-85.523|Grand Rapids|United States
GRU|-23.431|-46.470|São Paulo|Brazil
GRV|43.388|45.700|Grozny|Russia
GRZ|46.991|15.440|Feldkirchen bei Graz|Austria
GSM|26.755|55.902|Qeshm(Dayrestan)|Iran
GSO|36.099|-79.937|Greensboro|United States
GSV|51.713|46.171|Saratov|Russia
GUA|14.583|-90.528|Guatemala City|Guatemala
GUM|13.485|144.797|Hagåtña|Guam
GUW|47.121|51.820|Atyrau|Kazakhstan
GVA|46.238|6.109|Geneva|Switzerland
GWD|25.297|62.499|Gurandani|Pakistan
GXF|15.966|48.788|Seiyun|Yemen
GYD|40.473|50.051|Baku|Azerbaijan
GYE|-2.157|-79.884|Guayaquil|Ecuador
GYN|-16.632|-49.221|Goiânia|Brazil
GZT|36.947|37.479|Gaziantep|Turkey
HAJ|52.461|9.685|Hannover|Germany
HAK|19.935|110.459|Haikou (Meilan)|China
HAM|53.630|9.988|Hamburg|Germany
HAN|21.221|105.807|Hanoi (Soc Son)|Vietnam
HAQ|6.743|73.167|Haa Dhaalu Atoll|Maldives
HAS|27.438|41.686|Hail|Saudi Arabia
HAV|22.989|-82.409|Havana|Cuba
HBA|-42.837|147.513|Hobart (Cambridge)|Australia
HBE|30.932|29.696|Alexandria|Egypt
HDY|6.933|100.393|Hat Yai|Thailand
HEA|34.210|62.228|Guzara|Afghanistan
HEL|60.318|24.963|Helsinki (Vantaa)|Finland
HER|35.340|25.180|Heraklion|Greece
HET|40.480|111.573|Hohhot|China
HFE|31.988|116.977|Hefei|China
HGA|9.514|44.083|Hargeisa|Somalia
HGH|30.236|120.429|Hangzhou|China
HHN|49.946|7.262|Frankfurt am Main (Lautzenhausen)|Germany
HIA|33.793|119.127|Huai'an|China
HIJ|34.436|132.919|Hiroshima|Japan
HIR|-9.428|160.055|Honiara|Solomon Islands
HKD|41.770|140.822|Hakodate|Japan
HKG|22.312|113.915|Hong Kong|Hong Kong
HKT|8.113|98.317|Phuket|Thailand
HLA|-25.939|27.927|Johannesburg|South Africa
HLD|49.209|119.822|Hailar|China
HLP|-6.267|106.890|Jakarta|Indonesia
HMB|26.343|31.743|Suhaj|Egypt
HMO|29.093|-111.053|Hermosillo|Mexico
HND|35.550|139.787|Tokyo|Japan
HNL|21.318|-157.926|Honolulu, Oahu|United States
HOF|25.285|49.485|Hofuf|Saudi Arabia
HOG|20.785|-76.316|Holguin|Cuba
HOU|29.645|-95.277|Houston|United States
HPH|20.817|106.724|Haiphong (Hai An)|Vietnam
HRB|45.623|126.250|Harbin|China
HRE|-17.932|31.093|Harare|Zimbabwe
HRG|27.177|33.797|Hurghada|Egypt
HSA|43.311|68.550|Turkıstan|Kazakhstan
HSG|33.150|130.302|Saga|Japan
HSN|29.934|122.362|Zhoushan|China
HSR|22.379|71.039|Rajkot|India
HSS|29.186|75.741|Hisar|India
HTA|52.026|113.305|Chita|Russia
HUI|16.401|107.704|Huế|Vietnam
HUN|24.023|121.618|Hualien City|Taiwan
HUX|15.775|-96.260|Huatulco|Mexico
HWR|30.749|75.630|Halwara|India
HYD|17.231|78.430|Hyderabad|India
IAD|38.944|-77.456|Dulles|United States
IAH|29.984|-95.341|Houston|United States
IAR|57.561|40.157|Tunoshna|Russia
IAS|47.180|27.621|Iaşi|Romania
IBR|36.181|140.414|Omitama|Japan
IBZ|38.873|1.373|Ibiza (Eivissa)|Spain
ICN|37.469|126.451|Seoul|South Korea
IDR|22.721|75.801|Indore|India
IFN|32.755|51.884|Isfahan|Iran
IGU|-25.594|-54.489|Foz do Iguaçu|Brazil
IKA|35.416|51.152|Tehran|Iran
IKT|52.267|104.396|Irkutsk|Russia
IKU|42.586|76.701|Tamchy|Kyrgyzstan
ILO|10.833|122.493|Cabatuan|Philippines
ILR|8.440|4.494|Ilorin/Ogbomosho|Nigeria
IMF|24.760|93.897|Imphal|India
INC|38.323|106.393|Yinchuan|China
IND|39.717|-86.294|Indianapolis|United States
INI|43.337|21.856|Niš|Serbia
INN|47.260|11.344|Innsbruck|Austria
IOM|54.083|-4.624|Castletown, Rushen|Isle of Man
IPC|-27.165|-109.421|Isla De Pascua|Chile
IPH|4.567|101.092|Ipoh|Malaysia
IQQ|-20.536|-70.181|Iquique|Chile
IQT|-3.785|-73.309|Iquitos|Peru
ISB|33.549|72.826|Attock|Pakistan
ISK|20.119|73.913|Nashik|India
IST|41.275|28.732|Istanbul|Turkey
ITM|34.781|135.441|Osaka|Japan
IVL|68.607|27.405|Ivalo|Finland
IXB|26.681|88.329|Siliguri|India
IXC|30.674|76.788|Chandigarh|India
IXE|12.955|74.887|Mangaluru|India
IXZ|11.640|92.729|Port Blair|India
JAF|9.792|80.070|Jaffna|Sri Lanka
JAI|26.824|75.812|Jaipur|India
JAV|69.246|-51.052|Ilulissat|Greenland
JAX|30.492|-81.688|Jacksonville|United States
JCL|48.948|14.428|České Budějovice|Czech Republic
JED|21.680|39.157|Jeddah|Saudi Arabia
JFK|40.639|-73.779|New York|United States
JGN|39.859|98.339|Jiayuguan|China
JHB|1.641|103.670|Johor Bahru|Malaysia
JHG|21.975|100.762|Jinghong (Gasa)|China
JIB|11.547|43.160|Djibouti City|Djibouti
JIJ|9.332|42.912|Jijiga|Ethiopia
JJN|24.796|118.589|Quanzhou|China
JNB|-26.140|28.247|Johannesburg|South Africa
JPA|-7.149|-34.951|João Pessoa|Brazil
JRO|-3.427|37.074|Arusha|Tanzania
JTR|36.400|25.479|Santorini Island|Greece
JUB|4.872|31.601|Juba|South Sudan
JUJ|-24.393|-65.098|San Salvador de Jujuy|Argentina
JUL|-15.468|-70.157|Juliaca|Peru
KAD|10.696|7.320|Kaduna|Nigeria
KAN|12.046|8.524|Kano|Nigeria
KBL|34.566|69.212|Kabul|Afghanistan
KBV|8.096|98.989|Krabi|Thailand
KCH|1.487|110.353|Kuching|Malaysia
KCZ|33.545|133.670|Nankoku|Japan
KDH|31.506|65.848|Kandahar|Afghanistan
KDU|35.339|75.539|Skardu|Pakistan
KEF|63.985|-22.606|Reykjavík|Iceland
KEJ|55.270|86.107|Kemerovo|Russia
KER|30.271|56.950|Kerman|Iran
KGD|54.892|20.599|Kaliningrad|Russia
KGF|49.671|73.334|Karaganda|Kazakhstan
KGL|-1.969|30.140|Kigali|Rwanda
KGS|36.795|27.091|Kos Island|Greece
KHG|39.542|76.020|Kashgar|China
KHH|22.577|120.350|Kaohsiung (Xiaogang)|Taiwan
KHI|24.907|67.161|Karachi|Pakistan
KHN|28.865|115.903|Nanchang|China
KIH|26.525|53.980|Kish Island|Iran
KIJ|37.954|139.112|Niigata|Japan
KIK|35.470|44.349|Kirkuk|Iraq
KIM|-28.805|24.765|Kimberley|South Africa
KIN|17.936|-76.787|Kingston|Jamaica
KIS|-0.086|34.729|Kisumu|Kenya
KIX|34.427|135.244|Osaka|Japan
KJA|56.176|92.486|Krasnoyarsk|Russia
KKJ|33.846|131.035|Kitakyushu|Japan
KLO|11.679|122.376|Kalibo|Philippines
KLU|46.643|14.338|Klagenfurt am Wörthersee|Austria
KMG|25.110|102.937|Kunming|China
KMI|31.877|131.449|Miyazaki|Japan
KMJ|32.837|130.855|Kumamoto|Japan
KMQ|36.393|136.407|Kanazawa|Japan
KMS|6.715|-1.591|Kumasi|Ghana
KNO|3.638|98.871|Beringin|Indonesia
KOA|19.739|-156.046|Kailua-Kona|United States
KOJ|31.803|130.719|Kagoshima|Japan
KOS|10.571|103.632|Preah Sihanouk|Cambodia
KOV|53.329|69.595|Kokshetau|Kazakhstan
KQT|37.866|68.864|Bokhtar|Tajikistan
KRK|50.078|19.785|Balice|Poland
KRN|67.822|20.337|Kiruna|Sweden
KRR|45.034|39.174|Krasnodar|Russia
KRS|58.204|8.085|Kristiansand(Kjevik)|Norway
KRT|15.589|32.553|Khartoum|Sudan
KSA|5.357|162.958|Okat|Micronesia
KSF|51.418|9.392|Calden|Germany
KSN|53.207|63.550|Kostanay|Kazakhstan
KTI|11.360|104.921|Phnom Penh (Boeng Khyang)|Cambodia
KTM|27.697|85.359|Kathmandu|Nepal
KTT|67.701|24.847|Kittilä|Finland
KTW|50.476|19.081|Katowice|Poland
KUF|53.505|50.164|Samara|Russia
KUL|2.746|101.710|Sepang|Malaysia
KUN|54.964|24.086|Kaunas|Lithuania
KUO|63.007|27.798|Kuopio / Siilinjärvi|Finland
KUT|42.177|42.485|Kopitnari|Georgia
KVA|40.913|24.619|Kavala|Greece
KWE|26.542|106.804|Guiyang (Nanming)|China
KWI|29.224|47.970|Kuwait City|Kuwait
KWL|25.220|110.040|Guilin (Lingui)|China
KYA|37.979|32.562|Konya|Turkey
KZN|55.606|49.279|Kazan|Russia
KZO|44.707|65.592|Kyzylorda|Kazakhstan
LAE|-6.568|146.727|Lae|Papua New Guinea
LAO|18.175|120.531|Laoag City|Philippines
LAQ|32.789|21.955|Al Albraq|Libya
LAS|36.083|-115.152|Las Vegas|United States
LAX|33.943|-118.408|Los Angeles|United States
LBA|53.866|-1.661|Leeds, West Yorkshire|United Kingdom
LBD|40.215|69.695|Khujand|Tajikistan
LBV|0.459|9.412|Libreville|Gabon
LCA|34.875|33.625|Larnaca|Cyprus
LCJ|51.722|19.398|Łódź|Poland
LED|59.800|30.263|St. Petersburg|Russia
LEJ|51.421|12.233|Schkeuditz|Germany
LFW|6.166|1.255|Lomé|Togo
LGA|40.777|-73.873|New York|United States
LGB|33.817|-118.150|Long Beach|United States
LGK|6.330|99.729|Langkawi|Malaysia
LGW|51.149|-0.186|London|United Kingdom
LHE|31.522|74.404|Lahore|Pakistan
LHR|51.471|-0.460|London|United Kingdom
LHW|36.515|103.620|Lanzhou (Yongdeng)|China
LIH|21.974|-159.337|Lihue, Kauai|United States
LIL|50.567|3.102|Lesquin|France
LIM|-12.022|-77.114|Lima|Peru
LIN|45.445|9.277|Segrate (MI)|Italy
LIR|10.593|-85.544|Liberia|Costa Rica
LIS|38.781|-9.136|Lisbon|Portugal
LJG|26.677|100.245|Lijiang|China
LJU|46.224|14.458|Zgornji Brnik|Slovenia
LKO|26.761|80.889|Lucknow|India
LLA|65.544|22.122|Luleå|Sweden
LLW|-13.789|33.781|Lumbadzi|Malawi
LNZ|48.235|14.188|Linz|Austria
LOP|-8.760|116.278|Mataram (Pujut, Lombok Tengah)|Indonesia
LOS|6.577|3.321|Lagos|Nigeria
LPA|27.932|-15.387|Gran Canaria Island|Spain
LPB|-16.510|-68.189|La Paz / El Alto|Bolivia
LPI|58.405|15.684|Linköping|Sweden
LPL|53.335|-2.850|Liverpool|United Kingdom
LPP|61.045|28.145|Lappeenranta|Finland
LPQ|19.904|102.167|Luang Phabang|Laos
LRM|18.452|-68.911|La Romana|Dominican Republic
LTN|51.875|-0.368|Luton, Luton|United Kingdom
LTO|25.990|-111.348|Loreto|Mexico
LUN|-15.331|28.453|Lusaka|Zambia
LUX|49.627|6.212|Luxembourg|Luxembourg
LUZ|51.240|22.713|Lublin|Poland
LVI|-17.822|25.820|Livingstone|Zambia
LWN|40.750|43.859|Gyumri|Armenia
LXA|29.298|90.912|Shannan (Gonggar)|China
LXR|25.671|32.706|Luxor|Egypt
LYA|34.741|112.388|Luoyang (Laocheng)|China
LYG|34.414|119.179|Lianyungang|China
LYP|31.365|72.995|Faisalabad|Pakistan
LYS|45.726|5.090|Colombier-Saugnieu, Rhône|France
MAA|12.990|80.169|Chennai|India
MAD|40.493|-3.572|Madrid|Spain
MAH|39.863|4.219|Mahón (Maó)|Spain
MAJ|7.065|171.272|Majuro Atoll|Marshall Islands
MAN|53.349|-2.280|Manchester, Greater Manchester|United Kingdom
MAO|-3.039|-60.050|Manaus|Brazil
MAR|10.558|-71.729|Maracaibo|Venezuela
MBA|-4.035|39.594|Mombasa|Kenya
MBJ|18.503|-77.913|Montego Bay|Jamaica
MCI|39.302|-94.714|Kansas City|United States
MCO|28.429|-81.309|Orlando|United States
MCT|23.600|58.285|Muscat/Seeb|Oman
MCX|42.817|47.652|Makhachkala|Russia
MCY|-26.593|153.083|Maroochydore|Australia
MCZ|-9.513|-35.792|Maceió|Brazil
MDC|1.549|124.926|Manado|Indonesia
MDE|6.165|-75.423|Medellín|Colombia
MDL|21.702|95.978|Mandalay|Myanmar
MDT|40.193|-76.762|Harrisburg|United States
MDW|41.786|-87.752|Chicago|United States
MDZ|-32.832|-68.793|Mendoza|Argentina
MED|24.553|39.705|Medina|Saudi Arabia
MEL|-37.671|144.838|Melbourne|Australia
MEM|35.044|-89.976|Memphis|United States
MEX|19.436|-99.070|Mexico City|Mexico
MFM|22.150|113.592|Nossa Senhora do Carmo|Macau
MFU|-13.259|31.937|Mfuwe|Zambia
MGA|12.142|-86.168|Managua|Nicaragua
MGQ|2.014|45.305|Mogadishu|Somalia
MHD|36.235|59.643|Mashhad|Iran
MIA|25.796|-80.290|Miami|United States
MID|20.930|-89.645|Mérida|Mexico
MIU|11.854|13.081|Maiduguri|Nigeria
MJI|32.892|13.288|Tripoli|Libya
MJN|-15.667|46.351|Mahajanga|Madagascar
MKE|42.947|-87.897|Milwaukee|United States
MLA|35.846|14.492|Valletta|Malta
MLE|4.192|73.529|Malé|Maldives
MLM|19.850|-101.025|Morelia|Mexico
MMK|68.782|32.751|Murmansk|Russia
MMX|55.536|13.376|Malmö|Sweden
MNI|16.792|-62.193|Gerald's Park|Montserrat
MNL|14.509|121.020|Manila (Pasay)|Philippines
MPL|43.576|3.963|Montpellier/Méditerranée|France
MPM|-25.921|32.573|Maputo|Mozambique
MQF|53.392|58.755|Magnitogorsk|Russia
MQP|-25.383|31.105|Mbombela|South Africa
MRS|43.438|5.213|Marignane, Bouches-du-Rhône|France
MRU|-20.430|57.684|Plaine Magnien|Mauritius
MRV|44.225|43.082|Mineralnyye Vody|Russia
MSP|44.880|-93.222|Minneapolis|United States
MSQ|53.888|28.040|Minsk|Belarus
MST|50.911|5.769|Maastricht|Netherlands
MSU|-29.456|27.554|Maseru(Mazenod)|Lesotho
MSY|29.993|-90.265|New Orleans|United States
MTY|25.779|-100.107|Monterrey|Mexico
MUB|-19.970|23.431|Maun|Botswana
MUC|48.354|11.786|Munich|Germany
MUH|31.324|27.222|Marsa Matruh|Egypt
MUX|30.203|71.419|Multan|Pakistan
MVD|-34.836|-56.026|Ciudad de la Costa|Uruguay
MWX|34.991|126.383|Muan (Piseo-ri)|South Korea
MWZ|-2.447|32.936|Mwanza|Tanzania
MXP|45.631|8.728|Ferno (VA)|Italy
MYJ|33.827|132.700|Matsuyama|Japan
MYR|33.680|-78.928|Myrtle Beach|United States
MZG|23.569|119.628|Huxi|Taiwan
MZR|36.704|67.210|Mazar-i-Sharif|Afghanistan
MZT|23.163|-106.265|Mazatlàn|Mexico
NAG|21.092|79.047|Nagpur|India
NAJ|39.189|45.458|Nakhchivan|Azerbaijan
NAN|-17.762|177.438|Nadi|Fiji
NAP|40.886|14.291|Napoli|Italy
NAS|25.039|-77.466|Nassau|Bahamas
NAT|-5.770|-35.367|Natal|Brazil
NAV|38.772|34.535|Nevşehir|Turkey
NBJ|-9.051|13.499|Luanda (Ícolo e Bengo)|Angola
NBO|-1.319|36.928|Nairobi|Kenya
NCE|43.658|7.216|Nice, Alpes-Maritimes|France
NCL|55.038|-1.690|Newcastle upon Tyne, Tyne and Wear|United Kingdom
NCU|42.488|59.623|Nukus|Uzbekistan
NDB|20.932|-17.030|Nouadhibou|Mauritania
NDG|47.230|123.914|Qiqihar|China
NDJ|12.134|15.034|N'Djamena|Chad
NDR|34.989|-3.028|Al Aaroui|Morocco
NGB|29.827|121.462|Ningbo|China
NGO|34.858|136.805|Tokoname|Japan
NGS|32.917|129.914|Nagasaki|Japan
NIM|13.482|2.184|Niamey|Niger
NJC|60.949|76.484|Nizhnevartovsk|Russia
NJF|31.991|44.405|Najaf|Iraq
NKC|18.310|-15.970|Nouakchott|Mauritania
NKG|31.735|118.866|Nanjing|China
NLA|-12.965|28.516|Ndola|Zambia
NLU|19.744|-99.015|Mexico City|Mexico
NMI|18.985|73.065|Navi Mumbai|India
NNG|22.598|108.182|Nanning (Jiangnan)|China
NOC|53.910|-8.817|Charlestown|Ireland
NOS|-13.312|48.315|Nosy Be|Madagascar
NOU|-22.015|166.213|Nouméa (La Tontouta)|New Caledonia
NQN|-38.949|-68.156|Neuquén|Argentina
NQZ|51.027|71.467|Astana|Kazakhstan
NRN|51.601|6.141|Weeze|Germany
NRT|35.769|140.389|Narita|Japan
NSI|3.723|11.553|Yaoundé|Cameroon
NSK|69.308|87.326|Norilsk|Russia
NTE|47.153|-1.611|Nantes|France
NTL|-32.796|151.835|Williamtown|Australia
NUE|49.499|11.078|Nuremberg|Germany
NUM|27.924|35.294|Sharma|Saudi Arabia
NVT|-26.879|-48.651|Navegantes|Brazil
NYO|58.790|16.911|Nyköping|Sweden
NYT|19.624|96.201|Naypyitaw|Myanmar
OAK|37.720|-122.221|Oakland|United States
OAX|16.999|-96.726|Oaxaca|Mexico
OCS|0.911|9.330|Corisco Island|Equatorial Guinea
ODE|55.475|10.327|Odense|Denmark
OEC|-9.198|124.338|Oecussi-Ambeno|Timor-Leste
OGG|20.896|-156.432|Kahului|United States
OKA|26.192|127.640|Naha|Japan
OKC|35.393|-97.598|Oklahoma City|United States
OKJ|34.757|133.855|Okayama|Japan
OLB|40.899|9.518|Olbia (SS)|Italy
OMA|41.303|-95.894|Omaha|United States
OMO|43.282|17.846|Mostar|Bosnia and Herzegovina
OMR|47.025|21.902|Oradea|Romania
OMS|54.963|73.312|Omsk|Russia
ONT|34.056|-117.601|Ontario|United States
OOL|-28.166|153.507|Gold Coast|Australia
OPO|41.248|-8.681|Porto|Portugal
ORD|41.979|-87.905|Chicago|United States
ORF|36.895|-76.201|Norfolk|United States
ORK|51.841|-8.491|Cork|Ireland
ORN|35.621|-0.622|Es-Sénia|Algeria
ORU|-17.956|-67.076|Oruro|Bolivia
ORY|48.729|2.359|Paris (Orly, Val-de-Marne)|France
OSL|60.194|11.100|Oslo (Gardermoen)|Norway
OSR|49.696|18.111|Mošnov|Czech Republic
OSS|40.609|72.793|Osh|Kyrgyzstan
OST|51.200|2.875|Oostende|Belgium
OTP|44.572|26.103|Otopeni|Romania
OUA|12.353|-1.512|Ouagadougou|Burkina Faso
OUD|34.790|-1.926|Ahl Angad|Morocco
OUL|64.930|25.355|Oulu / Oulunsalo|Finland
OVB|55.020|82.619|Novosibirsk|Russia
OVD|43.564|-6.035|Ranón|Spain
OXB|11.894|-15.654|Bissau|Guinea-Bissau
OZG|30.266|-5.861|Zagora|Morocco
OZZ|30.939|-6.909|Ouarzazate|Morocco
PAD|51.613|8.617|Büren|Germany
PAP|18.580|-72.293|Port-au-Prince|Haiti
PBC|19.158|-98.372|Puebla|Mexico
PBH|27.403|89.425|Paro|Bhutan
PBM|5.453|-55.188|Paramaribo|Suriname
PCL|-8.378|-74.574|Pucallpa|Peru
PDG|-0.786|100.280|Padang (Katapiang)|Indonesia
PDL|37.741|-25.698|Ponta Delgada|Portugal
PDV|42.068|24.851|Plovdiv|Bulgaria
PDX|45.589|-122.598|Portland|United States
PED|50.015|15.740|Pardubice|Czech Republic
PEE|57.915|56.021|Perm|Russia
PEG|43.096|12.513|Perugia (PG)|Italy
PEK|40.077|116.597|Beijing|China
PEN|5.296|100.276|Penang|Malaysia
PER|-31.940|115.967|Perth|Australia
PEV|45.989|18.242|Pécs|Hungary
PEW|33.994|71.515|Peshawar|Pakistan
PFO|34.718|32.486|Paphos|Cyprus
PHC|5.015|6.950|Port Harcourt|Nigeria
PHE|-20.383|118.630|Port Hedland|Australia
PHH|28.184|84.015|Pokhara|Nepal
PHL|39.872|-75.241|Philadelphia|United States
PHX|33.435|-112.006|Phoenix|United States
PIE|27.910|-82.687|Pinellas Park|United States
PIK|55.501|-4.577|Prestwick, South Ayrshire|United Kingdom
PIT|40.492|-80.233|Pittsburgh|United States
PKC|53.169|158.451|Petropavlovsk-Kamchatsky|Russia
PKX|39.501|116.414|Beijing|China
PKZ|15.134|105.780|Pakse|Laos
PLQ|55.973|21.094|Palanga|Lithuania
PLS|21.774|-72.268|Providenciales|Turks and Caicos Islands
PLX|50.351|80.234|Semey|Kazakhstan
PLZ|-33.990|25.617|Gqeberha (Port Elizabeth)|South Africa
PMC|-41.443|-73.094|Puerto Montt|Chile
PMI|39.552|2.739|Palma de Mallorca|Spain
PMO|38.176|13.091|Palermo|Italy
PMV|10.913|-63.967|Isla Margarita|Venezuela
PNK|-0.152|109.404|Pontianak|Indonesia
PNQ|18.582|73.920|Pune|India
PNR|-4.816|11.887|Pointe Noire|Republic of the Congo
PNS|30.473|-87.187|Pensacola|United States
POA|-29.994|-51.167|Porto Alegre|Brazil
POG|-0.712|8.754|Port Gentil|Gabon
POM|-9.443|147.220|Port Moresby|Papua New Guinea
POS|10.595|-61.338|Port of Spain|Trinidad and Tobago
POZ|52.422|16.823|Poznań|Poland
PPG|-14.331|-170.710|Pago Pago|American Samoa
PPK|54.776|69.187|Petropavl|Kazakhstan
PPS|9.742|118.759|Puerto Princesa|Philippines
PPT|-17.553|-149.607|Papeete|French Polynesia
PQC|10.170|103.994|Phu Quoc Island|Vietnam
PRG|50.101|14.260|Prague|Czech Republic
PRN|42.573|21.036|Prishtina|Kosovo
PSA|43.684|10.393|Pisa (PI)|Italy
PSD|31.279|32.241|Port Said|Egypt
PSP|33.830|-116.507|Palm Springs|United States
PSR|42.431|14.183|Pescara|Italy
PTG|-23.845|29.459|Polokwane|South Africa
PTP|16.265|-61.533|Pointe-à-Pitre|Guadeloupe
PTY|9.071|-79.383|Tocumen|Panama
PUJ|18.567|-68.365|Punta Cana|Dominican Republic
PUQ|-53.003|-70.855|Punta Arenas|Chile
PUS|35.180|128.938|Busan|South Korea
PUY|44.894|13.922|Pula|Croatia
PVD|41.725|-71.426|Providence/Warwick|United States
PVG|31.143|121.805|Shanghai (Pudong)|China
PVH|-8.708|-63.902|Porto Velho|Brazil
PVR|20.680|-105.254|Puerto Vallarta|Mexico
PWM|43.646|-70.309|Portland|United States
PWQ|52.195|77.073|Pavlodar|Kazakhstan
PYK|35.776|50.827|Karaj|Iran
PZO|8.289|-62.760|Guyana City|Venezuela
PZU|19.435|37.234|Port Sudan|Sudan
QRO|20.619|-100.186|Querétaro|Mexico
RAI|14.941|-23.485|Praia|Cape Verde
RAK|31.605|-8.036|Marrakesh|Morocco
RAR|-21.203|-159.806|Avarua|Cook Islands
RBA|34.051|-6.752|Rabat|Morocco
RBR|-9.869|-67.894|Rio Branco|Brazil
RDU|35.879|-78.787|Raleigh/Durham|United States
REC|-8.127|-34.923|Recife|Brazil
RES|-27.450|-59.056|Resistencia|Argentina
REU|41.148|1.168|Reus|Spain
RGL|-51.609|-69.309|Rio Gallegos|Argentina
RGN|16.907|96.133|Yangon|Myanmar
RHO|36.405|28.086|Rhodes|Greece
RIC|37.505|-77.320|Richmond|United States
RIX|56.921|23.971|Riga|Latvia
RIY|14.662|49.375|Mukalla(Riyan)|Yemen
RJK|45.216|14.571|Rijeka(Omišalj)|Croatia
RKT|25.614|55.939|Ras Al Khaimah|United Arab Emirates
RKZ|29.351|89.299|Xigazê (Samzhubzê)|China
RMF|25.556|34.592|Marsa Alam|Egypt
RMI|44.020|12.612|Rimini (RN)|Italy
RML|6.822|79.886|Colombo|Sri Lanka
RMO|46.928|28.932|Chişinău|Moldova
RMQ|24.265|120.621|Taichung (Qingshui)|Taiwan
RMU|37.803|-1.125|Corvera|Spain
RNO|39.499|-119.768|Reno|United States
ROB|6.234|-10.362|Monrovia|Liberia
ROC|43.119|-77.672|Rochester|United States
ROP|14.173|145.241|Rota Island|Northern Mariana Islands
ROR|7.367|134.544|Babelthuap Island|Palau
ROS|-32.904|-60.785|Rosario|Argentina
RSI|25.628|37.089|Hanak|Saudi Arabia
RSW|26.535|-81.753|Fort Myers|United States
RTB|16.317|-86.523|Coxen Hole|Honduras
RTM|51.957|4.437|Rotterdam|Netherlands
RUH|24.958|46.699|Riyadh|Saudi Arabia
RUN|-20.890|55.519|Sainte-Marie|Réunion
RVN|66.563|25.830|Rovaniemi|Finland
RZE|50.110|22.024|Jasionka|Poland
SAG|19.689|74.374|Kakadi|India
SAH|15.476|44.220|Sanaa|Yemen
SAI|13.370|104.224|Siem Reap|Cambodia
SAL|13.444|-89.056|San Salvador (San Luis Talpa)|El Salvador
SAN|32.734|-117.190|San Diego|United States
SAP|15.453|-87.924|San Pedro Sula|Honduras
SAT|29.534|-98.470|San Antonio|United States
SAV|32.127|-81.200|Savannah|United States
SAW|40.899|29.309|Pendik, Istanbul|Turkey
SBD|34.097|-117.237|San Bernardino|United States
SBZ|45.786|24.087|Sibiu|Romania
SCL|-33.390|-70.795|Santiago|Chile
SCO|43.860|51.091|Aktau|Kazakhstan
SCQ|42.896|-8.415|Santiago de Compostela|Spain
SCR|61.165|12.834|Malung-Sälen|Sweden
SCU|19.975|-75.836|Santiago|Cuba
SCV|47.688|26.354|Suceava|Romania
SDF|38.171|-85.735|Louisville|United States
SDJ|38.140|140.917|Natori|Japan
SDQ|18.430|-69.669|Santo Domingo|Dominican Republic
SDU|-22.910|-43.163|Rio de Janeiro|Brazil
SEA|47.448|-122.310|Seattle|United States
SEZ|-4.674|55.522|Victoria|Seychelles
SFB|28.774|-81.235|Orlando|United States
SFO|37.620|-122.375|San Francisco|United States
SFS|14.795|120.272|Olongapo|Philippines
SGC|61.341|73.406|Surgut|Russia
SGN|10.819|106.652|Ho Chi Minh City|Vietnam
SHA|31.198|121.334|Shanghai (Minhang)|China
SHE|41.640|123.484|Shenyang|China
SHJ|25.329|55.517|Sharjah|United Arab Emirates
SHO|-26.359|31.717|Mpaka|Eswatini
SID|16.741|-22.949|Espargos|Cape Verde
SIN|1.350|103.994|Singapore|Singapore
SJC|37.362|-121.929|San Jose|United States
SJD|23.152|-109.721|San José del Cabo|Mexico
SJJ|43.825|18.331|Sarajevo|Bosnia and Herzegovina
SJO|9.994|-84.209|San José (Alajuela)|Costa Rica
SJU|18.439|-66.002|San Juan|Puerto Rico
SJW|38.281|114.697|Shijiazhuang|China
SKB|17.311|-62.719|Basseterre|Saint Kitts and Nevis
SKD|39.702|66.981|Samarkand|Uzbekistan
SKG|40.519|22.970|Thessaloniki|Greece
SKO|12.916|5.208|Sokoto|Nigeria
SKP|41.958|21.623|Ilinden|North Macedonia
SKT|32.536|74.365|Sialkot|Pakistan
SKX|54.125|45.212|Saransk|Russia
SLA|-24.856|-65.486|Salta|Argentina
SLC|40.789|-111.980|Salt Lake City|United States
SLL|17.039|54.091|Salalah|Oman
SLZ|-2.586|-44.235|São Luís|Brazil
SMF|38.695|-121.591|Sacramento|United States
SNA|33.675|-117.869|Santa Ana|United States
SNC|-2.210|-80.985|Salinas/La Libertad|Ecuador
SNN|52.702|-8.925|Shannon|Ireland
SNU|22.492|-79.943|Santa Clara|Cuba
SOC|-7.516|110.757|Surakarta|Indonesia
SOF|42.696|23.418|Sofia|Bulgaria
SPU|43.539|16.298|Split|Croatia
SPX|30.108|30.896|Al Jiza|Egypt
SRE|-19.247|-65.150|Sucre|Bolivia
SRG|-6.971|110.373|Semarang|Indonesia
SRQ|27.395|-82.554|Sarasota/Bradenton|United States
SSA|-12.909|-38.322|Salvador|Brazil
SSG|3.755|8.709|Malabo|Equatorial Guinea
SSH|27.977|34.395|Sharm El Sheikh|Egypt
STI|19.404|-70.604|Santiago|Dominican Republic
STL|38.749|-90.370|St Louis|United States
STN|51.885|0.235|London, Essex|United Kingdom
STR|48.690|9.222|Stuttgart|Germany
STT|18.337|-64.973|Charlotte Amalie|U.S. Virgin Islands
STV|21.116|72.743|Surat|India
SUB|-7.380|112.787|Surabaya|Indonesia
SUF|38.906|16.246|Lamezia Terme (CZ)|Italy
SUI|42.858|41.128|Sukhumi|Georgia
SUV|-18.044|178.561|Nausori|Fiji
SVD|13.160|-61.149|Kingstown|Saint Vincent and the Grenadines
SVG|58.877|5.638|Stavanger|Norway
SVO|55.977|37.387|Moscow|Russia
SVQ|37.418|-5.893|Seville|Spain
SVX|56.743|60.803|Yekaterinburg|Russia
SWA|23.552|116.503|Jieyang (Rongcheng)|China
SWF|41.504|-74.109|Newburgh|United States
SXB|48.538|7.628|Strasbourg|France
SXM|18.041|-63.109|Sint Maarten|Sint Maarten
SXR|33.987|74.774|Srinagar|India
SYD|-33.946|151.177|Sydney (Mascot)|Australia
SYR|43.111|-76.106|Syracuse|United States
SYX|18.303|109.412|Sanya (Tianya)|China
SYZ|29.539|52.590|Shiraz|Iran
SZB|3.131|101.549|Subang|Malaysia
SZG|47.793|13.004|Salzburg|Austria
SZX|22.639|113.803|Shenzhen|China
SZZ|53.585|14.902|Szczecin(Glewice)|Poland
TAB|11.150|-60.831|Scarborough|Trinidad and Tobago
TAE|35.894|128.657|Daegu|South Korea
TAG|9.573|123.770|Panglao|Philippines
TAK|34.215|134.015|Takamatsu|Japan
TAO|36.362|120.088|Qingdao (Jiaozhou)|China
TAS|41.258|69.281|Tashkent|Uzbekistan
TAZ|41.760|59.836|Daşoguz|Turkmenistan
TBS|41.669|44.955|Tbilisi|Georgia
TBU|-21.241|-175.149|Nuku'alofa|Tonga
TBZ|38.134|46.235|Tabriz|Iran
TET|-16.105|33.640|Tete|Mozambique
TFN|28.483|-16.342|Tenerife|Spain
TFS|28.044|-16.573|Tenerife|Spain
TFU|30.313|104.441|Chengdu (Jianyang)|China
TGD|42.359|19.252|Podgorica|Montenegro
THR|35.689|51.314|Tehran|Iran
TIA|41.415|19.721|Rinas|Albania
TIF|21.485|40.544|Taif|Saudi Arabia
TIJ|32.541|-116.970|Tijuana|Mexico
TIR|13.632|79.540|Tirupati|India
TJM|57.179|65.328|Tyumen|Russia
TJU|37.988|69.805|Kulob|Tajikistan
TKK|7.462|151.843|Weno Island|Micronesia
TKS|34.133|134.608|Tokushima|Japan
TKU|60.514|22.263|Turku|Finland
TLC|19.337|-99.566|Toluca|Mexico
TLL|59.413|24.833|Tallinn|Estonia
TLM|35.013|-1.457|Zenata|Algeria
TLS|43.629|1.364|Toulouse/Blagnac|France
TLV|32.011|34.887|Tel Aviv|Israel
TML|9.554|-0.866|Tamale|Ghana
TMM|-18.114|49.392|Toamasina|Madagascar
TMP|61.414|23.604|Tampere / Pirkkala|Finland
TMR|22.811|5.451|Tamanrasset|Algeria
TMS|0.378|6.712|São Tomé|São Tomé and Principe
TNA|36.857|117.216|Jinan (Licheng)|China
TNG|35.732|-5.921|Tangier|Morocco
TNN|22.950|120.206|Tainan (Rende)|Taiwan
TNR|-18.797|47.479|Antananarivo|Madagascar
TOF|56.380|85.208|Tomsk|Russia
TOM|16.730|-3.008|Timbuktu|Mali
TOS|69.683|18.919|Tromsø|Norway
TPA|27.976|-82.533|Tampa|United States
TPE|25.078|121.233|Taoyuan|Taiwan
TQO|20.172|-87.660|Tulum|Mexico
TRD|63.458|10.924|Trondheim|Norway
TRF|59.187|10.259|Sandefjord(Torp)|Norway
TRN|45.201|7.650|Caselle Torinese (TO)|Italy
TRS|45.828|13.467|Ronchi dei Legionari/Trieste|Italy
TRU|-8.082|-79.109|Trujillo|Peru
TRV|8.482|76.920|Thiruvananthapuram|India
TRW|1.382|173.147|South Tarawa|Kiribati
TRZ|10.763|78.718|Tiruchirappalli|India
TSA|25.067|121.553|Taipei (Songshan)|Taiwan
TSF|45.648|12.194|Treviso (TV)|Italy
TSN|39.124|117.346|Tianjin|China
TSR|45.810|21.338|Timişoara|Romania
TTU|35.594|-5.320|Tétouan|Morocco
TUC|-26.837|-65.104|San Miguel de Tucumán|Argentina
TUK|25.985|63.029|Turbat|Pakistan
TUL|36.197|-95.886|Tulsa|United States
TUN|36.851|10.227|Tunis|Tunisia
TUS|32.115|-110.938|Tucson|United States
TUU|28.371|36.625|Tabuk|Saudi Arabia
TXN|29.733|118.256|Huangshan|China
TYN|37.747|112.628|Taiyuan|China
TYS|35.811|-83.994|Knoxville/Maryville|United States
TZL|44.460|18.724|Dubrave Gornje|Bosnia and Herzegovina
UBN|47.647|106.820|Ulaanbaatar (Sergelen)|Mongolia
UET|30.251|66.938|Quetta|Pakistan
UFA|54.557|55.874|Ufa|Russia
UGC|41.583|60.643|Urgench|Uzbekistan
UIO|-0.125|-78.354|Quito|Ecuador
UKB|34.633|135.224|Kobe|Japan
UKK|50.035|82.496|Ust-Kamenogorsk (Oskemen)|Kazakhstan
ULH|26.484|38.117|Al-Ula|Saudi Arabia
UME|63.792|20.283|Umeå|Sweden
UPG|-5.076|119.554|Makassar|Indonesia
URA|51.152|51.544|Uralsk|Kazakhstan
URC|43.914|87.479|Ürümqi|China
USM|9.548|100.062|Na Thon (Ko Samui Island)|Thailand
UTH|17.386|102.789|Udon Thani|Thailand
UTP|12.680|101.005|Rayong|Thailand
UUD|51.809|107.440|Ulan Ude|Russia
UUS|46.885|142.717|Yuzhno-Sakhalinsk|Russia
UVF|13.733|-60.953|Vieux Fort|Saint Lucia
UYU|-20.441|-66.858|Quijarro|Bolivia
VAA|63.050|21.763|Vaasa|Finland
VAR|43.232|27.825|Varna|Bulgaria
VAV|-18.585|-173.962|Vava'u Island|Tonga
VBY|57.663|18.346|Visby|Sweden
VCA|10.083|105.709|Can Tho|Vietnam
VCE|45.505|12.352|Venezia (VE)|Italy
VCP|-23.007|-47.135|Campinas|Brazil
VER|19.140|-96.189|Veracruz|Mexico
VFA|-18.097|25.837|Victoria Falls|Zimbabwe
VGA|16.530|80.805|Vijayawada|India
VIE|48.110|16.570|Vienna|Austria
VIL|23.718|-15.932|Dakhla|Western Sahara (disputed territory)
VIX|-20.258|-40.285|Vitória|Brazil
VKO|55.591|37.262|Moscow|Russia
VLC|39.489|-0.481|Valencia|Spain
VLI|-17.699|168.320|Port Vila|Vanuatu
VLN|10.150|-67.928|Valencia|Venezuela
VNO|54.634|25.286|Vilnius|Lithuania
VNS|25.452|82.863|Varanasi|India
VOG|48.781|44.339|Volgograd|Russia
VRA|23.034|-81.435|Matanzas|Cuba
VRN|45.395|10.887|Caselle (VR)|Italy
VSA|17.994|-92.818|Villahermosa|Mexico
VST|59.589|16.634|Stockholm / Västerås|Sweden
VTE|17.985|102.567|Vientiane|Laos
VTZ|17.972|83.504|Visakhapatnam|India
VVI|-17.645|-63.135|Santa Cruz|Bolivia
VVO|43.396|132.148|Artyom|Russia
VXE|16.833|-25.055|São Pedro|Cape Verde
WAW|52.166|20.967|Warsaw|Poland
WDH|-22.480|17.471|Windhoek|Namibia
WLG|-41.327|174.807|Wellington|New Zealand
WLS|-13.239|-176.199|Wallis Island|Wallis and Futuna
WMI|52.451|20.652|Nowy Dwór Mazowiecki|Poland
WNZ|27.911|120.853|Wenzhou (Longwan)|China
WRO|51.104|16.882|Wrocław|Poland
WSI|-33.883|150.713|Sydney|Australia
WTB|-27.558|151.793|Toowoomba|Australia
WUH|30.775|114.214|Wuhan (Huangpi)|China
WUX|31.497|120.430|Wuxi|China
WVB|-22.979|14.647|Walvis Bay(Rooikop)|Namibia
XBJ|32.897|59.281|Birjand|Iran
XIY|34.442|108.762|Xi'an|China
XMN|24.544|118.127|Xiamen|China
XNN|36.528|102.040|Haidong (Huzhu Tu Autonomous County)|China
XPL|14.382|-87.621|Palmerola|Honduras
XXX|90.000|0.000|North Pole|Greenland
YAP|9.499|138.083|Yap Island|Micronesia
YCU|35.118|111.034|Yuncheng (Yanhu)|China
YEG|53.310|-113.580|Edmonton|Canada
YHM|43.171|-79.929|Hamilton|Canada
YHZ|44.881|-63.509|Halifax|Canada
YIA|-7.905|110.057|Yogyakarta|Indonesia
YIW|29.342|120.031|Yiwu/Jinhua|China
YKS|62.093|129.771|Yakutsk|Russia
YLW|49.956|-119.378|Kelowna|Canada
YNB|24.144|38.063|Yanbu|Saudi Arabia
YNT|37.660|120.978|Yantai|China
YNY|38.060|128.670|Gonghang-ro|South Korea
YNZ|33.428|120.205|Yancheng (Tinghu)|China
YOW|45.322|-75.669|Ottawa|Canada
YQB|46.791|-71.393|Quebec|Canada
YQG|42.276|-82.956|Windsor|Canada
YUL|45.468|-73.742|Montréal|Canada
YVR|49.194|-123.184|Vancouver|Canada
YWG|49.910|-97.240|Winnipeg|Canada
YXE|52.171|-106.701|Saskatoon|Canada
YYC|51.119|-114.010|Calgary|Canada
YYJ|48.647|-123.428|Victoria|Canada
YYT|47.619|-52.752|St. John's|Canada
YYZ|43.676|-79.629|Toronto|Canada
ZAD|44.097|15.354|Zadar|Croatia
ZAG|45.743|16.069|Velika Gorica|Croatia
ZAH|29.476|60.906|Zahedan|Iran
ZAM|6.922|122.060|Zamboanga|Philippines
ZAZ|41.666|-1.042|Zaragoza|Spain
ZCO|-38.926|-72.651|Temuco|Chile
ZHA|21.482|110.590|Zhanjiang|China
ZIA|55.553|38.150|Moscow|Russia
ZIH|17.602|-101.461|Ixtapa|Mexico
ZNZ|-6.222|39.225|Zanzibar|Tanzania
ZQN|-45.019|168.746|Queenstown|New Zealand
ZRH|47.458|8.548|Zurich|Switzerland
ZSA|24.063|-74.523|San Salvador|Bahamas
ZSE|-21.319|55.423|Saint-Pierre|Réunion
ZTH|37.751|20.884|Zakynthos|Greece
ZUH|22.006|113.376|Zhuhai (Jinwan)|China
ZYL|24.964|91.865|Sylhet|Bangladesh
`;
