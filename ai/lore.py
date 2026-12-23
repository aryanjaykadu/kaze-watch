"""What Kaze's character reader learns from: who someone is, what their music
sounds like, how the player should bend it, and what they look like.

Each line is  names | music | sound | body | hue.  Values run 0 to 1, except
rate and treble which run -1 to 1. Anything left out is 0.
"""
SOUND = ['rate', 'bass', 'treble', 'muffle', 'drive', 'crush', 'space', 'echo', 'spin', 'wobble', 'ring', 'hollow']
BODY = ['bulk', 'tall', 'horns', 'ears', 'wings', 'spikes', 'plates', 'flame', 'tentacles', 'eyes', 'hood', 'wisp']

WHO = '''
stone giant, mountain giant, colossus, titan | slow heavy epic drums, huge brass, doom | rate -.6 bass .9 space .45 drive .15 | bulk 1 tall .9 plates .5 eyes .3 | 95
ogre, troll, cave brute | slow heavy stomping sludge metal, deep drums | rate -.5 bass 1 drive .45 | bulk 1 tall .6 horns .3 ears .4 eyes .3 | 80
speedster, sprinter, lightning runner, racer | very fast energetic electronic dance, drum and bass | rate .75 treble .4 | bulk .1 tall .5 spikes .3 plates .3 eyes .3 | 190
hummingbird, tiny fairy, pixie | fast sparkling delicate bells, light and playful | rate .8 treble .6 space .25 | bulk 0 tall .1 wings .9 eyes .3 | 300
ghost, phantom, spirit, wraith | haunting eerie ethereal ambient, distant voices | rate -.2 space .95 echo .35 hollow .3 | bulk .2 tall .6 wisp 1 eyes .3 hood .4 | 175
banshee, wailing ghost | eerie wailing female voice, dark ambient, reverb | space 1 treble .5 echo .5 | bulk .1 tall .7 wisp .9 hood .5 eyes .3 | 200
vampire, count, creature of the night | gothic organ, dark romantic strings, minor key | rate -.15 bass .4 space .6 | bulk .3 tall .8 wings .5 ears .4 hood .6 eyes .3 | 350
werewolf, wolf, beast of the moon | dark aggressive rock with pounding drums | bass .6 drive .5 | bulk .7 tall .6 ears .9 spikes .5 eyes .3 | 40
dragon, wyrm, fire drake | epic orchestral battle music with choir and war drums | rate -.2 bass .8 drive .35 space .5 | bulk .8 tall .7 horns .8 wings 1 spikes .7 flame .4 eyes .3 | 20
phoenix, firebird | soaring uplifting orchestral, triumphant rising strings | space .5 treble .4 | bulk .3 tall .7 wings 1 flame .9 eyes .3 | 25
fire elemental, flame spirit, living flame | hot energetic latin percussion and fiery guitar | drive .5 treble .3 rate .15 | bulk .5 tall .7 flame 1 eyes .3 | 15
ice queen, frost witch, snow spirit | cold crystalline ambient, glassy bells, winter piano | treble .6 space .7 rate -.1 | bulk .2 tall .8 spikes .5 horns .4 eyes .3 | 195
storm god, thunder god, king of storms | thunderous epic drums and brass, powerful cinematic | bass .9 space .6 drive .3 echo .2 | bulk .9 tall .9 horns .5 flame .3 eyes .3 | 215
sea monster, kraken, leviathan, deep one | deep dark underwater drones, slow ominous bass | rate -.5 bass .8 muffle .8 space .6 wobble .4 | bulk .9 tall .5 tentacles 1 eyes .7 | 185
mermaid, siren, sea nymph | dreamy underwater harp and soft female vocals | muffle .45 space .6 wobble .4 | bulk .1 tall .6 wisp .8 ears .3 eyes .3 | 170
octopus, squid, jellyfish | calm floating underwater ambient synth pads | muffle .7 wobble .7 space .5 rate -.2 | bulk .4 tall .3 tentacles 1 eyes .3 | 280
deep sea diver, submarine captain | muffled underwater ambient, sonar pings, calm | muffle .9 space .4 rate -.15 | bulk .6 tall .5 plates .7 eyes 0 | 205
pirate, pirate captain, buccaneer | rousing sea shanty, accordion and fiddle, adventurous | wobble .2 bass .3 | bulk .5 tall .6 hood .3 eyes 0 | 35
sailor, lighthouse keeper | gentle folk guitar, lonely accordion, ocean calm | space .4 muffle .2 | bulk .4 tall .5 hood .5 eyes .3 | 210
robot, android, machine, automaton | robotic electronic, cold techno, mechanical beats | ring .6 crush .4 treble .2 | bulk .6 tall .6 plates 1 eyes .3 | 160
broken robot, rusty old robot, glitching machine | glitchy broken electronic, industrial noise | ring .7 crush .7 wobble .4 | bulk .6 tall .5 plates 1 spikes .2 eyes 0 | 30
cyborg, cyberpunk hacker, netrunner | dark synthwave, cyberpunk bass, driving electronic | drive .35 bass .5 echo .2 | bulk .4 tall .6 plates .7 eyes 0 hood .3 | 310
arcade hero, pixel hero, video game character | 8-bit chiptune, retro video game music | crush 1 treble .3 rate .15 | bulk .4 tall .3 plates .6 eyes .3 | 120
alien, extraterrestrial, visitor from another planet | strange spacey synthesizer, otherworldly theremin | spin .6 ring .3 space .4 wobble .4 | bulk .2 tall .7 eyes .9 ears .2 | 130
astronaut, space explorer, cosmonaut | vast ambient space synth, slow and weightless | space .8 spin .4 rate -.2 muffle .2 | bulk .6 tall .5 plates .7 eyes 0 | 220
star pilot, spaceship captain, galactic smuggler | adventurous cinematic synth and brass, spacey | space .4 spin .3 bass .3 | bulk .4 tall .6 plates .4 eyes .3 | 230
time traveller, chrononaut | psychedelic electronic with ticking clocks and echoes | echo .7 spin .5 wobble .3 | bulk .3 tall .7 hood .3 eyes .3 | 260
wizard, sorcerer, old mage, enchanter | mystical fantasy harp, celesta, magical orchestral | space .6 echo .3 treble .2 | bulk .3 tall .9 hood 1 eyes .3 | 265
witch, sorceress, hag | dark mysterious folk, plucked strings, spooky | space .4 wobble .3 rate -.1 | bulk .2 tall .8 hood .9 eyes .3 | 285
necromancer, dark lord, lich king | ominous dark ambient choir, slow funeral march | rate -.45 bass .6 space .8 | bulk .5 tall 1 hood .8 horns .7 spikes .4 eyes .3 | 110
demon, devil, hell lord | brutal death metal, distorted guitars, blast beats | drive 1 bass .6 rate -.15 | bulk .8 tall .8 horns 1 wings .6 spikes .4 flame .3 eyes .3 | 0
angel, seraph, guardian angel | heavenly choir, soft uplifting strings, peaceful | space .85 treble .3 | bulk .3 tall .8 wings 1 eyes .3 | 50
knight, paladin, armoured hero | heroic medieval orchestral, brass fanfare, marching drums | space .5 bass .4 | bulk .6 tall .7 plates 1 eyes 0 | 210
queen, king, emperor, royalty | majestic baroque orchestra, regal brass and strings | space .55 | bulk .4 tall .9 horns .4 hood .3 eyes .3 | 45
samurai, ronin, sword master | tense japanese taiko drums and shamisen | space .35 bass .3 | bulk .5 tall .7 horns .6 plates .7 eyes .3 | 5
ninja, assassin, shadow thief, spy | stealthy tense minimal bass and percussion, spy jazz | muffle .3 bass .4 hollow .3 | bulk .2 tall .5 hood .8 eyes .3 | 240
viking, barbarian, berserker, warrior | tribal war drums, aggressive nordic folk metal | bass .8 drive .4 | bulk .8 tall .7 horns .9 spikes .2 eyes .3 | 25
gladiator, champion, arena fighter | epic hype trap drums and brass, stadium energy | bass .8 drive .3 space .4 | bulk .8 tall .7 plates .5 spikes .3 eyes .3 | 30
boxer, prizefighter, wrestler | hard hitting hip hop beats, aggressive rap instrumental | bass .9 drive .25 | bulk .8 tall .5 eyes .3 | 10
superhero, caped hero, masked hero | triumphant heroic orchestral theme, soaring brass | space .4 bass .4 rate .05 | bulk .7 tall .8 hood .3 ears .1 eyes .3 | 220
supervillain, evil genius, mad scientist | sinister quirky orchestral, dark playful villain theme | ring .2 wobble .4 bass .4 | bulk .3 tall .7 horns .2 plates .2 eyes 0 flame .3 | 100
vigilante, dark detective in the rain, bat | brooding dark cinematic, deep brass pulses, rain | rate -.2 bass .6 space .5 muffle .2 | bulk .6 tall .8 ears .8 wings .4 hood .5 eyes .3 | 245
detective, private eye, noir investigator | smoky noir jazz, slow saxophone, double bass | muffle .3 space .3 rate -.1 | bulk .3 tall .7 hood .7 eyes .3 | 40
cowboy, gunslinger, outlaw | spaghetti western twangy guitar and whistling | echo .3 space .3 | bulk .4 tall .7 hood .6 eyes .3 | 30
punk rocker, rebel, anarchist | fast loud distorted punk rock guitars | drive .9 rate .2 | bulk .3 tall .6 spikes 1 eyes .3 | 330
rock star, guitar hero, metalhead | electric guitar solo, loud stadium rock | drive .7 space .4 | bulk .3 tall .7 spikes .6 eyes .3 | 350
dj, raver, club kid | pounding techno, club house music, four on the floor | bass .8 spin .2 | bulk .3 tall .6 ears .5 eyes 0 | 300
disco king, disco queen, dancer | funky groovy disco, slap bass, strings, danceable | bass .5 rate .05 treble .3 | bulk .3 tall .6 hood .3 eyes .3 | 320
rapper, street poet, hustler | hip hop beat with heavy 808 bass, boom bap | bass 1 | bulk .5 tall .6 hood .6 eyes 0 | 55
jazz singer, lounge singer, crooner | smooth warm lounge jazz, piano trio, soft | space .3 muffle .15 drive .1 | bulk .3 tall .6 eyes .3 | 35
opera singer, diva, phantom of the opera | dramatic opera voice with orchestra | space .7 treble .2 | bulk .6 tall .7 hood .3 eyes .3 | 340
monk, hermit, meditation master | calm meditation music, singing bowls, zen flute | space .7 rate -.3 | bulk .4 tall .4 hood .8 eyes .3 | 45
druid, forest guardian, tree spirit, ent | earthy forest folk, wooden flute, gentle and ancient | space .35 rate -.2 | bulk .8 tall 1 horns .9 eyes .3 | 105
elf, woodland archer, ranger | celtic harp and flute, enchanted forest | space .4 treble .2 | bulk .2 tall .7 ears 1 hood .3 eyes .3 | 125
dwarf, miner, blacksmith | hearty tavern folk with hammering percussion | bass .5 | bulk .8 tall .1 hood .3 plates .4 eyes .3 | 30
goblin, imp, gremlin | mischievous bouncy pizzicato and odd percussion | rate .5 wobble .3 treble .2 | bulk .3 tall .1 ears 1 horns .2 eyes .3 | 100
cat, stray cat, sleepy cat | cozy lo-fi hip hop, soft jazzy piano, relaxed | muffle .4 drive .15 rate -.1 | bulk .3 tall .3 ears .9 eyes .3 | 30
fox, trickster, fox spirit | playful clever japanese folk, light percussion | rate .1 wobble .2 | bulk .2 tall .4 ears 1 wisp .4 eyes .3 | 20
panda, bear, big friendly bear | warm cuddly acoustic, slow and gentle | rate -.2 bass .4 muffle .2 | bulk 1 tall .5 ears .5 eyes .3 | 140
gorilla, jungle king, ape | tribal jungle percussion, deep drums | bass .8 | bulk 1 tall .6 ears .2 eyes .3 | 85
dinosaur, t rex, lizard king | massive stomping bass, heavy dubstep growls | bass 1 drive .5 rate -.25 | bulk .9 tall .8 spikes .8 eyes .3 | 110
bird, eagle, falcon | soaring airy strings, open sky, uplifting | space .5 treble .4 | bulk .3 tall .5 wings 1 eyes .3 | 200
butterfly, moth | delicate gentle piano and music box | treble .4 space .4 wobble .2 | bulk .1 tall .3 wings 1 ears .4 eyes .5 | 295
insect, bee, swarm, beetle | buzzing minimal techno, busy fast percussion | ring .4 rate .4 | bulk .4 tall .2 wings .7 ears .5 tentacles .3 eyes .9 | 60
spider, spider queen | creepy tense horror strings, crawling | hollow .4 space .3 echo .3 | bulk .5 tall .2 tentacles .9 eyes 1 | 275
slime, blob, jelly monster | squishy wobbly bass, funny quirky electronic | wobble 1 bass .6 muffle .3 | bulk 1 tall .1 wisp .4 eyes .6 | 130
crystal golem, gem guardian | shimmering glassy synth arpeggios, sparkling | treble .7 space .5 echo .3 | bulk .8 tall .7 spikes .8 plates .7 eyes 0 | 180
scarecrow, haunted doll, puppet | creepy music box, detuned waltz, unsettling | wobble .7 crush .2 space .3 | bulk .2 tall .7 hood .8 eyes .3 | 40
clown, jester, circus ringmaster | manic circus organ, carnival waltz | wobble .4 rate .3 | bulk .4 tall .6 ears .3 horns .4 eyes .3 | 330
zombie, undead, walking corpse | slow creepy horror drones, shuffling beat | rate -.55 muffle .4 bass .4 | bulk .5 tall .5 eyes .1 spikes .1 | 90
baby, toddler, little kid | cute lullaby, toy piano, gentle and sweet | rate .3 treble .2 | bulk .4 tall 0 eyes .3 | 50
grandmother, grandfather, old storyteller | nostalgic old vinyl, crackly warm vintage waltz | muffle .5 crush .15 drive .15 | bulk .5 tall .3 hood .3 eyes .3 | 40
chef, baker, cook | cheerful bouncy italian accordion and jazz guitar | treble .1 | bulk .6 tall .5 hood .6 eyes .3 | 30
student, night owl studying, writer | calm lo-fi beats for studying, mellow piano | muffle .3 drive .1 | bulk .3 tall .4 hood .5 eyes .3 | 210
office worker, tired commuter | mellow downtempo electronic, easy listening | muffle .2 | bulk .4 tall .5 eyes .3 | 200
athlete, footballer, gym rat, bodybuilder | high energy workout edm, motivational, pumping | bass .8 rate .2 | bulk .8 tall .6 eyes .3 | 15
cricketer, batsman, bowler | upbeat stadium anthem, crowd claps, indian drums | bass .5 space .3 | bulk .5 tall .6 plates .4 eyes .3 | 210
bollywood hero, film star | grand bollywood orchestral, dhol drums, romantic | space .4 bass .4 | bulk .5 tall .7 eyes .3 | 330
lover, romantic poet, hopeless romantic | tender romantic piano and strings, love ballad | space .5 | bulk .3 tall .6 eyes .3 | 345
heartbroken teenager, lonely soul | sad slow piano, melancholic, emotional | rate -.3 space .6 muffle .2 | bulk .2 tall .5 hood .7 eyes .3 | 220
surfer, beach bum | sunny laid back reggae and surf guitar | space .3 wobble .15 | bulk .4 tall .6 eyes 0 | 185
hippie, dreamer, stargazer | psychedelic folk rock, sitar, hazy and warm | spin .6 wobble .5 space .4 | bulk .3 tall .6 hood .3 eyes .5 | 290
soldier, commander, general | military march, snare drums, tense cinematic | bass .4 | bulk .6 tall .6 plates .6 eyes .3 | 90
fortune teller, oracle, mystic | exotic mysterious middle eastern oud and percussion | echo .3 space .5 | bulk .3 tall .5 hood .9 eyes .7 | 280
desert nomad, pharaoh, mummy | ancient egyptian desert music, slow hypnotic drums | space .4 rate -.15 bass .3 | bulk .5 tall .7 hood .8 eyes .3 | 45
shapeshifter, trickster god, chaos | unpredictable experimental electronic, weird | spin .6 ring .4 wobble .5 | bulk .5 tall .6 horns .5 tentacles .5 eyes .7 | 310
invisible man, nobody, shadow | sparse minimal ambient, nearly silent, subtle | hollow .8 muffle .4 space .5 | bulk .2 tall .6 wisp .5 hood .6 eyes .1 | 240
cloud, wind spirit, breeze, air elemental | airy light ambient pads, gentle flute, breathy | space .7 spin .3 treble .3 | bulk .3 tall .6 wisp 1 ears .3 eyes .3 | 165
magma monster, lava golem, volcano | crushing industrial metal, deep distorted bass | drive .9 bass 1 rate -.35 | bulk 1 tall .7 flame .7 plates .6 spikes .4 eyes .3 | 12
sun, sun god, bringer of light | bright joyful uplifting pop, sunny and warm | treble .4 space .2 rate .1 | bulk .5 tall .8 flame .7 horns .3 eyes .3 | 50
moon goddess, moon spirit, daughter of the night | serene nocturne, soft piano and pads, dreamy | space .7 rate -.2 muffle .2 | bulk .2 tall .8 horns .5 wisp .4 eyes .3 | 235
'''

WHERE = '''
in the rain, in a storm, under grey skies | rainy melancholic moody | muffle .25 space .2 |
at midnight, late at night, in the dark | dark nocturnal quiet | muffle .15 space .2 rate -.1 |
in space, floating in orbit, on the moon | vast spacey ambient synth | space .5 spin .3 rate -.1 |
under the sea, underwater, at the bottom of the ocean | underwater muffled dreamy | muffle .7 wobble .4 |
in a cave, deep underground, in a dungeon | dark echoing cavernous | space .6 echo .4 bass .2 |
in a cathedral, in an ancient temple | choir and organ, sacred, reverberant | space .9 |
at a party, in a nightclub, on the dance floor | party dance club beat | bass .6 rate .1 |
in the gym, lifting weights, working out, going for a run | high energy workout, pumping beat | bass .6 rate .2 |
going into battle, at war, in the final fight | epic battle war drums | bass .5 drive .3 space .3 |
running away, being chased, escaping | fast tense chase music | rate .45 drive .1 |
walking home, going for a walk, taking the long way home | easy mellow walking pace | muffle .1 |
driving at night, on the highway, on a road trip | night drive synthwave, steady beat | bass .4 echo .15 |
falling asleep, taking a nap, in bed, resting | sleepy calm soft lullaby | rate -.35 muffle .4 space .3 |
studying, reading a book, in the library, doing homework | calm focus lo-fi, instrumental | muffle .3 hollow .2 |
in the snow, on a frozen lake, in winter | cold wintry sparse bells | treble .3 space .4 |
in the desert, under the burning sun | hot dry desert guitar and percussion | space .2 drive .1 |
in the forest, in the woods, among the trees | forest folk, flute, natural | space .25 |
on the beach, on holiday, on an island | tropical sunny relaxed | wobble .1 |
in the city, on the subway, in neon streets | urban electronic, hip hop groove | bass .35 |
in an arcade, inside a video game | 8-bit chiptune retro game | crush .8 |
in a haunted house, in a graveyard | spooky horror eerie | space .5 wobble .3 |
at a wedding, on a first date, in love | romantic tender strings | space .3 |
after a breakup, missing someone, crying | sad slow emotional piano | rate -.25 space .3 |
winning, celebrating, on top of the world | triumphant joyful celebration | treble .2 bass .3 |
on stage, at a festival, in a stadium | stadium live concert crowd | space .6 bass .4 |
in the kitchen, cooking dinner, cleaning the house | cheerful upbeat groovy | |
in a dream, daydreaming, half asleep | dreamy hazy shoegaze pads | space .6 wobble .3 spin .2 |
in the old west, in a saloon | western twang honky tonk piano | crush .1 |
in the year 3000, in the future | futuristic electronic | ring .2 spin .2 |
in the 1920s, on an old radio | vintage gramophone swing jazz | muffle .6 crush .2 |
'''

MOOD = '''
tired, exhausted, sleepy, weary | slow sleepy soft | rate -.35 muffle .3 |
angry, furious, raging, bitter | aggressive loud distorted | drive .6 bass .3 | spikes .3
sad, lonely, heartbroken, melancholy | sad melancholic slow minor key | rate -.25 space .3 |
happy, cheerful, joyful | happy upbeat bright major key | treble .3 rate .1 |
brave, heroic, fearless | heroic triumphant epic | bass .3 space .2 |
scared, terrified, nervous, anxious | tense suspenseful nervous strings | hollow .2 wobble .2 |
tiny, small, little | light delicate small sound | rate .4 treble .3 | bulk -.4 tall -.6
giant, huge, enormous, massive | huge heavy massive low | rate -.4 bass .6 | bulk .5 tall .4
fast, quick, hyperactive, caffeinated | very fast energetic | rate .6 | bulk -.2
slow, lazy, chilled out, relaxed | slow relaxed chill | rate -.35 |
old, ancient, forgotten | old ancient slow, vintage | muffle .3 rate -.15 |
evil, wicked, cursed | dark sinister ominous | rate -.15 bass .4 | horns .5 spikes .2
gentle, kind, quiet, shy | soft gentle quiet acoustic | muffle .15 |
crazy, mad, chaotic, unhinged | chaotic wild experimental | wobble .4 spin .3 drive .2 |
cosmic, starborn, interstellar | cosmic spacey synth | space .4 spin .4 |
electric, neon, cybernetic | electronic synth neon | ring .2 drive .2 | plates .4
haunted, ghostly, undead | haunting eerie reverb | space .6 | wisp .4
fiery, burning, molten | fiery intense hot | drive .4 | flame .8
frozen, icy | cold glassy crystalline | treble .4 space .3 | spikes .3
drunk, dizzy, dazed | woozy detuned swaying | wobble .8 spin .3 |
confident, cool, stylish | cool confident groove, funky | bass .4 |
horned | dark tribal | | horns .8
winged, flying, soaring | airy soaring | space .2 | wings .9
armoured, metal, iron | metallic industrial hard | ring .2 | plates .9
four eyed, many eyed | strange alien | | eyes .7
hooded, cloaked, mysterious | mysterious dark subtle | space .2 | hood .9
'''


def values(text, keys):
    words = text.split()
    pairs = dict(zip(words[::2], map(float, words[1::2])))
    assert set(pairs) <= set(keys), set(pairs) - set(keys)
    return [pairs.get(k, 0.) for k in keys]


def table(text, who=False):
    rows = []
    for line in text.strip().splitlines():
        part = [p.strip() for p in line.split('|')] + ['']
        rows.append(dict(names=[n.strip() for n in part[0].split(',')], music=part[1],
                         sound=values(part[2], SOUND), body=values(part[3], BODY),
                         hue=float(part[4]) if who else None))
    return rows


who, where, mood = table(WHO, True), table(WHERE), table(MOOD)

# The ten forms on the dial. These are fixed, so their music is described by hand.
FORMS = [
    dict(id='goliath', name='Big bear', line='Slow, warm and heavy', hue=95, music='slow heavy epic drums, huge brass, doom, powerful', sound='rate -.62 bass .9 space .35 drive .12', body='bulk 1 tall .85 plates .45 horns .25 eyes .3'),
    dict(id='volt', name='Speedy dino', line='Everything a little too fast', hue=62, music='very fast energetic electronic dance music, drum and bass', sound='rate .7 treble .35 bass .2', body='bulk .12 tall .6 spikes .75 ears .3 eyes .3'),
    dict(id='wraith', name='Little ghost', line='Singing in an empty hall', hue=172, music='haunting eerie ethereal ambient music with distant voices', sound='rate -.22 space 1 echo .3 hollow .25', body='bulk .25 tall .7 wisp 1 hood .75 eyes .3'),
    dict(id='bitwise', name='Cardboard robot', line='Raised by game consoles', hue=125, music='8-bit chiptune, retro video game music', sound='crush 1 treble .25 rate .12', body='bulk .5 tall .3 plates 1 ears .35 eyes .3'),
    dict(id='fathom', name='Baby octopus', line='Heard from under the sea', hue=190, music='calm deep underwater ambient music, dreamy and slow', sound='muffle .85 wobble .5 space .4 bass .4 rate -.18', body='bulk .75 tall .4 tentacles 1 eyes .65'),
    dict(id='orbit', name='Daydreamer', line='The song floats around your head', hue=255, music='psychedelic spacey synthesizer music', sound='spin 1 space .35 wobble .15', body='bulk .2 tall .65 eyes 1 horns .3 wisp .3'),
    dict(id='ember', name='Campfire', line='Warm and crackly, late at night', hue=28, music='warm cozy lo-fi hip hop, mellow jazzy piano', sound='muffle .42 drive .28 crush .12 wobble .22 rate -.12', body='bulk .4 tall .5 flame 1 eyes .3'),
    dict(id='riot', name='Tiny dragon', line='Very small, very loud', hue=4, music='aggressive distorted guitars, loud rock and metal', sound='drive 1 bass .45 treble .2', body='bulk .7 tall .7 horns 1 spikes .6 eyes .3'),
    dict(id='halo', name='Songbird', line='Big open sky, everyone singing', hue=48, music='triumphant epic orchestral music, heroic and uplifting', sound='space .7 echo .25 bass .4 treble .3', body='bulk .45 tall .85 wings 1 eyes .3'),
    dict(id='hush', name='Quiet bunny', line='The voice tiptoes back', hue=215, music='soft gentle quiet acoustic piano, calm and peaceful', sound='hollow 1 muffle .15 space .2', body='bulk .35 tall .3 ears 1 eyes .3 hood .2'),
]
