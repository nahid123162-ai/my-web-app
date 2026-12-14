export interface BangladeshDistrict {
  name: string;
  code: string;
  upazilas: string[];
}

/**
 * All 64 Districts of Bangladesh with standardized 3-letter branch prefixes
 * and primary Upazilas / Thanas for fast, accurate outlet registration.
 */
export const BANGLADESH_DISTRICTS: BangladeshDistrict[] = [
  { name: 'Dhaka', code: 'DHK', upazilas: ['Mirpur', 'Uttara', 'Gulshan', 'Dhanmondi', 'Motijheel', 'Mohammadpur', 'Savar', 'Dhamrai', 'Keraniganj', 'Nawabganj', 'Dohar'] },
  { name: 'Chattogram', code: 'CTG', upazilas: ['Double Mooring', 'Panchlaish', 'Kotwali', 'Halishahar', 'Sitakunda', 'Patiya', 'Raozan', 'Hathazari', 'Mirsharai', 'Anwara', 'Boalkhali'] },
  { name: 'Sylhet', code: 'SYL', upazilas: ['Sylhet Sadar', 'Beanibazar', 'Golapganj', 'Bishwanath', 'Zakiganj', 'Fenchuganj', 'Jaintiapur', 'Kanaighat', 'Companiganj'] },
  { name: 'Gazipur', code: 'GAZ', upazilas: ['Gazipur Sadar', 'Tongi', 'Kaliakair', 'Kaliganj', 'Kapasia', 'Sreepur'] },
  { name: 'Narayanganj', code: 'NRG', upazilas: ['Narayanganj Sadar', 'Fatullah', 'Siddhirganj', 'Bandar', 'Rupganj', 'Sonargaon', 'Araihazar'] },
  { name: 'Cumilla', code: 'CUM', upazilas: ['Cumilla Sadar', 'Daudkandi', 'Chandina', 'Laksam', 'Muradnagar', 'Debidwar', 'Barura', 'Chauddagram', 'Burichang'] },
  { name: 'Rajshahi', code: 'RAJ', upazilas: ['Boalia', 'Rajpara', 'Motihar', 'Paba', 'Godagari', 'Tanore', 'Bagmara', 'Charghat', 'Puthia'] },
  { name: 'Khulna', code: 'KHL', upazilas: ['Khulna Sadar', 'Sonadanga', 'Khalishpur', 'Daulatpur', 'Dumuria', 'Paikgachha', 'Batiaghata', 'Rupsha', 'Phultala'] },
  { name: 'Barishal', code: 'BAR', upazilas: ['Barishal Sadar', 'Bakerganj', 'Babuganj', 'Banaripara', 'Gournadi', 'Mehendiganj', 'Muladi', 'Wazirpur'] },
  { name: 'Rangpur', code: 'RNG', upazilas: ['Rangpur Sadar', 'Mithapukur', 'Pirganj', 'Badarganj', 'Gangachara', 'Kaunia', 'Pirgachha', 'Taraganj'] },
  { name: 'Mymensingh', code: 'MYM', upazilas: ['Mymensingh Sadar', 'Trishal', 'Bhaluka', 'Muktagachha', 'Gaffargaon', 'Fulbaria', 'Ishwarganj', 'Nandail'] },
  { name: "Cox's Bazar", code: 'CXB', upazilas: ["Cox's Bazar Sadar", 'Chakaria', 'Teknaf', 'Ukhiya', 'Ramu', 'Maheshkhali', 'Pekua', 'Kutubdia'] },
  { name: 'Bogura', code: 'BOG', upazilas: ['Bogura Sadar', 'Sherpur', 'Shibganj', 'Shajahanpur', 'Sariakandi', 'Sonatala', 'Gabtali', 'Dhunat'] },
  { name: 'Jashore', code: 'JAS', upazilas: ['Jashore Sadar', 'Benapole', 'Jhikargachha', 'Abhaynagar', 'Manirampur', 'Keshabpur', 'Bagherpara', 'Chaugachha'] },
  { name: 'Noakhali', code: 'NOA', upazilas: ['Noakhali Sadar', 'Begumganj', 'Chatkhil', 'Companiganj', 'Hatiya', 'Senbagh', 'Sonaimuri', 'Subarnachar'] },
  { name: 'Feni', code: 'FEN', upazilas: ['Feni Sadar', 'Chhagalnaiya', 'Daganbhuiyan', 'Parshuram', 'Sonagazi', 'Fulgazi'] },
  { name: 'Brahmanbaria', code: 'BBR', upazilas: ['Brahmanbaria Sadar', 'Ashuganj', 'Kasba', 'Nabinagar', 'Bancharampur', 'Sarail', 'Nasirnagar'] },
  { name: 'Chandpur', code: 'CHD', upazilas: ['Chandpur Sadar', 'Hajiganj', 'Matlab North', 'Matlab South', 'Shahrasti', 'Faridganj', 'Kachua'] },
  { name: 'Tangail', code: 'TNG', upazilas: ['Tangail Sadar', 'Mirzapur', 'Madhupur', 'Kalihati', 'Ghatail', 'Sakhipur', 'Gopalpur', 'Bhuapur'] },
  { name: 'Narsingdi', code: 'NRS', upazilas: ['Narsingdi Sadar', 'Madhabdi', 'Palash', 'Shibpur', 'Raipura', 'Belabo', 'Monohardi'] },
  { name: 'Munshiganj', code: 'MUN', upazilas: ['Munshiganj Sadar', 'Sreenagar', 'Sirajdikhan', 'Lohajang', 'Tongibari', 'Gazaria'] },
  { name: 'Manikganj', code: 'MNK', upazilas: ['Manikganj Sadar', 'Singair', 'Saturia', 'Shibalaya', 'Ghior', 'Harirampur', 'Daulatpur'] },
  { name: 'Kishoreganj', code: 'KIS', upazilas: ['Kishoreganj Sadar', 'Bhairab', 'Bajitpur', 'Katiadi', 'Karimganj', 'Pakundia', 'Hossainpur'] },
  { name: 'Faridpur', code: 'FAR', upazilas: ['Faridpur Sadar', 'Bhanga', 'Boalmari', 'Alfadanga', 'Madhukhali', 'Nagarkanda', 'Sadarpur'] },
  { name: 'Gopalganj', code: 'GOP', upazilas: ['Gopalganj Sadar', 'Tungipara', 'Kotalipara', 'Kashiani', 'Muksudpur'] },
  { name: 'Madaripur', code: 'MAD', upazilas: ['Madaripur Sadar', 'Shibchar', 'Kalkini', 'Rajoir', 'Dasar'] },
  { name: 'Rajbari', code: 'RJB', upazilas: ['Rajbari Sadar', 'Pangsha', 'Goalanda', 'Baliakandi', 'Kalukhali'] },
  { name: 'Shariatpur', code: 'SHR', upazilas: ['Shariatpur Sadar', 'Zajira', 'Naria', 'Bhedarganj', 'Damudya', 'Gosairhat'] },
  { name: 'Jamalpur', code: 'JAM', upazilas: ['Jamalpur Sadar', 'Sarishabari', 'Melandaha', 'Islampur', 'Dewanganj', 'Madarganj', 'Bakshiganj'] },
  { name: 'Netrokona', code: 'NET', upazilas: ['Netrokona Sadar', 'Kendua', 'Madan', 'Mohanganj', 'Durgapur', 'Kalmakanda', 'Purbadhala'] },
  { name: 'Sherpur', code: 'SHP', upazilas: ['Sherpur Sadar', 'Nalitabari', 'Nakla', 'Sreebardi', 'Jhenaigati'] },
  { name: 'Dinajpur', code: 'DIN', upazilas: ['Dinajpur Sadar', 'Birampur', 'Parbatipur', 'Phulbari', 'Setabganj', 'Birganj', 'Chirirbandar'] },
  { name: 'Kurigram', code: 'KUR', upazilas: ['Kurigram Sadar', 'Nageshwari', 'Ulipur', 'Chilmari', 'Bhurungamari', 'Rajarhat'] },
  { name: 'Gaibandha', code: 'GAI', upazilas: ['Gaibandha Sadar', 'Gobindaganj', 'Palashbari', 'Sundarganj', 'Sadullapur', 'Saghata'] },
  { name: 'Lalmonirhat', code: 'LAL', upazilas: ['Lalmonirhat Sadar', 'Patgram', 'Hatibandha', 'Kaliganj', 'Aditmari'] },
  { name: 'Nilphamari', code: 'NIL', upazilas: ['Nilphamari Sadar', 'Saidpur', 'Jaldhaka', 'Domar', 'Dimla', 'Kishoreganj'] },
  { name: 'Panchagarh', code: 'PAN', upazilas: ['Panchagarh Sadar', 'Tetulia', 'Boda', 'Debiganj', 'Atwari'] },
  { name: 'Thakurgaon', code: 'THK', upazilas: ['Thakurgaon Sadar', 'Pirganj', 'Ranisankail', 'Baliadangi', 'Haripur'] },
  { name: 'Sirajganj', code: 'SIR', upazilas: ['Sirajganj Sadar', 'Ullapara', 'Shahjadpur', 'Belkuchi', 'Kazipur', 'Raiganj', 'Kamarkhanda'] },
  { name: 'Pabna', code: 'PAB', upazilas: ['Pabna Sadar', 'Ishwardi', 'Bera', 'Santhia', 'Sujanagar', 'Chatmohar', 'Bhangura'] },
  { name: 'Natore', code: 'NAT', upazilas: ['Natore Sadar', 'Singra', 'Baraigram', 'Gurudaspur', 'Lalpur', 'Bagatipara'] },
  { name: 'Naogaon', code: 'NAO', upazilas: ['Naogaon Sadar', 'Mohadevpur', 'Patnitala', 'Manda', 'Atrai', 'Raninagar', 'Sapahar'] },
  { name: 'Chapainawabganj', code: 'CPN', upazilas: ['Chapainawabganj Sadar', 'Shibganj', 'Gomastapur', 'Nachole', 'Bholahat'] },
  { name: 'Joypurhat', code: 'JOY', upazilas: ['Joypurhat Sadar', 'Panchbibi', 'Kalai', 'Akkelpur', 'Khetlal'] },
  { name: 'Kushtia', code: 'KUS', upazilas: ['Kushtia Sadar', 'Kumarkhali', 'Bheramara', 'Mirpur', 'Daulatpur', 'Khoksa'] },
  { name: 'Jhenaidah', code: 'JHE', upazilas: ['Jhenaidah Sadar', 'Kaliganj', 'Kotchandpur', 'Maheshpur', 'Shailkupa', 'Harinakundu'] },
  { name: 'Satkhira', code: 'SAT', upazilas: ['Satkhira Sadar', 'Kaliganj', 'Shyamnagar', 'Tala', 'Kalaroa', 'Assasuni', 'Debhata'] },
  { name: 'Bagerhat', code: 'BAG', upazilas: ['Bagerhat Sadar', 'Mongla', 'Fakirhat', 'Mollahat', 'Morrelganj', 'Rampal', 'Chitalmari'] },
  { name: 'Chuadanga', code: 'CHU', upazilas: ['Chuadanga Sadar', 'Alamdanga', 'Damurhuda', 'Jibannagar'] },
  { name: 'Meherpur', code: 'MEH', upazilas: ['Meherpur Sadar', 'Gangni', 'Mujibnagar'] },
  { name: 'Magura', code: 'MAG', upazilas: ['Magura Sadar', 'Sreepur', 'Shalikha', 'Mohammadpur'] },
  { name: 'Narail', code: 'NRL', upazilas: ['Narail Sadar', 'Lohagara', 'Kalia'] },
  { name: 'Bhola', code: 'BHO', upazilas: ['Bhola Sadar', 'Char Fasson', 'Lalmohan', 'Borhanuddin', 'Daulatkhan', 'Tazumuddin'] },
  { name: 'Patuakhali', code: 'PAT', upazilas: ['Patuakhali Sadar', 'Kalapara', 'Galachipa', 'Bauphal', 'Dashmina', 'Mirzaganj'] },
  { name: 'Pirojpur', code: 'PIR', upazilas: ['Pirojpur Sadar', 'Mathbaria', 'Bhandaria', 'Nazirpur', 'Nesarabad', 'Kawkhali'] },
  { name: 'Barguna', code: 'BRG', upazilas: ['Barguna Sadar', 'Amtali', 'Patharghata', 'Betagi', 'Bamna', 'Taltali'] },
  { name: 'Jhalokati', code: 'JHA', upazilas: ['Jhalokati Sadar', 'Nalchity', 'Rajapur', 'Kathalia'] },
  { name: 'Moulvibazar', code: 'MOU', upazilas: ['Moulvibazar Sadar', 'Sreemangal', 'Kulaura', 'Barlekha', 'Kamalganj', 'Rajnagar', 'Juri'] },
  { name: 'Habiganj', code: 'HAB', upazilas: ['Habiganj Sadar', 'Madhabpur', 'Chunarughat', 'Nabiganj', 'Bahubal', 'Shaistaganj'] },
  { name: 'Sunamganj', code: 'SUN', upazilas: ['Sunamganj Sadar', 'Chhatak', 'Jagannathpur', 'Derai', 'Tahirpur', 'Bishwamvarpur'] },
  { name: 'Lakshmipur', code: 'LAK', upazilas: ['Lakshmipur Sadar', 'Raipur', 'Ramganj', 'Ramgati', 'Kamalnagar'] },
  { name: 'Rangamati', code: 'RGM', upazilas: ['Rangamati Sadar', 'Kaptai', 'Baghaichhari', 'Barkal', 'Langadu', 'Naniarchar'] },
  { name: 'Bandarban', code: 'BND', upazilas: ['Bandarban Sadar', 'Lama', 'Thanchi', 'Ruma', 'Naikhongchhari', 'Rowangchhari'] },
  { name: 'Khagrachhari', code: 'KHG', upazilas: ['Khagrachhari Sadar', 'Dighinala', 'Panchhari', 'Matiranga', 'Ramgarh', 'Manikchhari'] },
];

export function getDistrictCodePrefix(districtName: string): string {
  const trimmed = districtName.trim().toLowerCase();
  const found = BANGLADESH_DISTRICTS.find((d) => d.name.toLowerCase() === trimmed);
  if (found) return found.code;
  const letters = districtName.replace(/[^a-zA-Z]/g, '').toUpperCase();
  return (letters.slice(0, 3) || 'BDL').padEnd(3, 'X');
}

export function getUpazilasForDistrict(districtName: string): string[] {
  const trimmed = districtName.trim().toLowerCase();
  const found = BANGLADESH_DISTRICTS.find((d) => d.name.toLowerCase() === trimmed);
  return found ? found.upazilas : [];
}
