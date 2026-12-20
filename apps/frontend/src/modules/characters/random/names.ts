import { pick, type Random } from "./picks";

type Names = { first: readonly string[]; last: readonly string[] };

const words = (text: string) => text.split(" ");

/** Names made up for this app, by the code of the official species; they serve every language. */
const NAMES: Record<string, Names> = {
  human: {
    first: words("Alrik Berit Corvin Dalia Edwin Fenja Gereon Hilka Ilsa Jorin Kester Liora Marek Nerina Oswin Petra Ravena Soren Tilda Wendel"),
    last: words("Aschenbrück Birkental Dornfeld Eichwald Falkenried Grauquell Hagedorn Kaltwasser Lindmark Morgenau Rabenhorst Steinbach Tannhauer Weidengrund"),
  },
  elf: {
    first: words("Aelyndra Caelith Elowyr Faelar Ilythen Laenor Maerisyl Naevys Orilien Saevel Sylwen Taerion Thalyss Vaelis Ylvaine Zephirel"),
    last: words("Abendtau Blattgold Federhauch Mondquell Morgenlicht Nebelpfad Silberast Sternensang Sommerwind Taublüte Weidenruf Winterblick"),
  },
  dwarf: {
    first: words("Baldrun Borgrim Dagrid Dorrik Eldra Hargrun Gudra Hulda Kolgrim Magrit Norbrek Orsa Rundrik Sigrun Thorgal Ulfmar"),
    last: words("Ambosshand Bronzebart Eisenstirn Erzgrund Felsenfaust Funkenschlag Goldader Granitherz Hammerfall Kupferkessel Steinwacht Tiefenhall"),
  },
  halfling: {
    first: words("Anni Bodo Dilla Emmo Finni Hanno Jolle Kilo Lotti Merle Nille Olli Pippa Rosalie Tobi Wim"),
    last: words("Apfelkorn Butterblum Flinkfuß Gartentor Haselnuss Hügelheim Kleeblatt Krautwinkel Ofenwarm Rübenacker Sonnenhang Teekessel"),
  },
  gnome: {
    first: words("Bimpel Dindra Ellwik Fizzo Glimma Jebbin Kwilla Lunik Minka Nobbel Orla Quentin Rizzi Tinka Wobbin Zilla"),
    last: words("Blitzrad Dampfpfeife Edelschliff Federwerk Funkenfall Glimmerstein Kurbelwelle Murmelbach Quarzauge Schraubdreh Tüftelgut Zahnkranz"),
  },
  dragonborn: {
    first: words("Arkzath Belraxa Dravash Ezhira Gorvax Irzaketh Jhorrak Kavrazi Lorzhen Mirraxis Nalkesh Orzhava Rhazdar Sivrakh Tazhira Vorrazh"),
    last: words("Azhkaran Drezhanor Gharvoth Irrakhazir Jhezzarak Korvashir Mazhrakul Orvathrix Razzakesh Sharrvonak Tharazhul Vezhkaroth"),
  },
  "half-orc": {
    first: words("Arga Brakka Durz Ghorra Harguk Irsha Karrug Lurka Morgash Narzha Orrog Rukhar Shurra Torvuk Urgha Zarrok"),
    last: words("Blutmond Dornenfell Eisenzahn Grimmhauer Knochenbrecher Narbenhand Rotklaue Schattenfaust Steinkiefer Sturmschädel Wolfsblut Zornesruf"),
  },
  tiefling: {
    first: words("Azriel Belisande Carmor Dovaria Ezriah Ferrox Iskara Kazriel Lilura Malvir Nemira Orivas Rhazia Sevrin Velkara Zarion"),
    last: words("Aschenherz Dämmerglut Dunkelschwur Funkenmal Glutauge Hoffnung Nachtfeuer Rauchschleier Schattenlied Schwefelrose Sühne Zwielicht"),
  },
  goliath: {
    first: words("Aukra Dorrun Egrun Garoka Hekuna Ithmar Kaldur Lovak Maruna Nalgor Orukai Paruna Rekkan Thulak Uvara Vokun"),
    last: words("Bergruf Donnergang Felsenträger Gipfelstürmer Lawinenherz Nebelgrat Schneeblick Steinwurf Sturmrücken Wolkensteiger"),
  },
};
NAMES.orc = NAMES["half-orc"]!;
NAMES["half-elf"] = { first: [...NAMES.human!.first, ...NAMES.elf!.first], last: [...NAMES.human!.last, ...NAMES.elf!.last] };

/** A name fitting the species; own species get a human one. */
export function randomName(speciesCode: string, random: Random): string {
  const names = NAMES[speciesCode] ?? NAMES.human!;
  return `${pick(names.first, random)} ${pick(names.last, random)}`;
}
