// Everything the bar pours. To add a classic, add one entry to `classics`.
// A step is [text, ingredients it adds, what else happens]: ice, garnish, salt, foam, stir, shake, blend,
// or where it happens from then on: mixing, shaker, blender, serve. A drink with no such words is built in its own glass.
const Bar = (() => {
  // id: name, colour, usual measure, colour strength (clear things barely tint a drink), unit.
  const ml = (name,color,pour,tint = .3) => ({name,color,pour,tint,unit:"ml",step:5,max:120});
  const piece = (name,color,pour,unit,volume = 0,tint = 0) => ({name,color,pour,tint,unit,volume,step:1,max:12});
  const shelf = {
    "Spirits": {
      rye:ml("Rye whiskey","#c8702a",50,.9), bourbon:ml("Bourbon","#d08030",50,.9), cognac:ml("Cognac","#c9691f",35,.9),
      rum:ml("White rum","#eef0e4",50), tequila:ml("Tequila","#ece7c4",50), gin:ml("Gin","#dfeef2",30),
      vodka:ml("Vodka","#e6eef5",50), vanilla:ml("Vanilla vodka","#f1e4bd",45)
    },
    "Liqueurs": {
      vermouth:ml("Sweet vermouth","#93272c",25,1.3), campari:ml("Campari","#e5282f",30,1.6), amaretto:ml("Amaretto","#b8581c",35,1),
      triplesec:ml("Triple sec","#f6b46a",20,.4), coffee:ml("Coffee liqueur","#4a2614",30,1.6), passoa:ml("Passion fruit liqueur","#f0672f",15,1)
    },
    "Fresh": {
      lime:ml("Lime juice","#c9e27a",25,.8), lemon:ml("Lemon juice","#f7e06a",25,.8), passion:ml("Passion fruit purée","#f79a12",30,2.6),
      espresso:ml("Espresso","#2e1609",30,2), mint:piece("Mint","#4fae5a",8,"leaves"), jalapeno:piece("Jalapeño","#5da63c",3,"slices")
    },
    "Finish": {
      syrup:ml("Sugar syrup","#f6efdc",10), agave:ml("Agave syrup","#e5b865",10,.5), bitters:piece("Angostura bitters","#7d2b17",2,"dashes",1,6),
      egg:ml("Egg white","#fbf3df",15,.5), soda:ml("Soda water","#e8f4f7",60,.1), prosecco:ml("Prosecco","#f4e3a1",50,.3),
      crushed:piece("Crushed ice","#e9f5fb",1,"cups",110,60)
    }
  };
  const ingredients = Object.assign({},...Object.values(shelf));

  // How much each glass holds in ml, and how much of that ice takes up when it's served with ice.
  // Their shapes are in glass.js.
  const glasses = {
    coupe:{name:"coupe",holds:160},
    martini:{name:"martini glass",holds:165},
    rocks:{name:"rocks glass",holds:215,ice:75},
    highball:{name:"highball",holds:270,ice:70},
    margarita:{name:"margarita glass",holds:240}
  };

  // Where drinks are made. `ice` is the room it takes in ml, `cubes` how many are drawn, `every` the measuring marks.
  const vessels = {
    mixing:{name:"mixing glass",holds:400,ice:110,cubes:4,every:100},
    shaker:{name:"shaker",holds:400,ice:110,cubes:4},
    blender:{name:"blender",holds:480,ice:0,cubes:3,every:100},
    jug:{name:"1 litre jug",holds:1550,ice:300,cubes:7,every:250},
    bigjug:{name:"2 litre jug",holds:3000,ice:550,cubes:9,every:500}
  };

  // tone: the drink's colour near the top and at the bottom.
  // rooms: page colours for the Glossy and Pop looks (middle, edge) and the glow behind Neon.
  const classics = [
    {name:"Manhattan",glass:"coupe",garnish:"cherry",tone:["#d8401c","#6d0f0a"],rooms:[["#e27488","#7d1230"],["#ffab9b","#ff8475"],"#4a0f24"],
      taste:"Strong, smooth and a little spicy.",
      story:"New York, some time before 1882. Legend says it was mixed for a party at the Manhattan Club. Nobody has ever proved it.",
      mix:{rye:50,vermouth:20,bitters:1},
      steps:[
        ["Stir everything over ice in a mixing glass for 30 seconds.","rye vermouth bitters","mixing ice stir"],
        ["Strain into a chilled coupe.","","serve"],
        ["Drop in a cherry.","","garnish"]]},
    {name:"French Connection",glass:"rocks",tone:["#f08a22","#a83c08"],rooms:[["#63bdb4","#0f5a58"],["#ffdf95","#ffc24a"],"#0b3d3c"],
      taste:"Warm cognac with sweet almond.",
      story:"Two bottles, no shaking. It's said to be named after the 1971 Gene Hackman thriller, though it's far calmer than that car chase.",
      mix:{cognac:35,amaretto:35},
      steps:[
        ["Fill a rocks glass with ice.","","ice"],
        ["Pour in the cognac, then the amaretto.","cognac amaretto"],
        ["Stir gently.","","stir"]]},
    {name:"Amaretto Sour",glass:"rocks",garnish:"lemon",tone:["#ffae3d","#d96512"],rooms:[["#e893bd","#8f2358"],["#ffc2d8","#ff9cc0"],"#45133a"],
      taste:"Almond and lemon under a silky foam.",
      story:"Bartenders loved to mock this sugary 1970s hit. In 2012 Jeffrey Morgenthaler added bourbon and egg white, and minds changed.",
      mix:{amaretto:45,bourbon:20,lemon:30,syrup:5,egg:15},
      steps:[
        ["Dry shake everything without ice for 15 seconds, to build the foam.","amaretto bourbon lemon syrup egg","shaker shake foam"],
        ["Add ice and shake hard until cold.","","ice shake"],
        ["Strain over fresh ice.","","serve ice"],
        ["Finish with a lemon wheel.","","garnish"]]},
    {name:"Pornstar Martini",glass:"coupe",foam:"#fff0d2",side:"prosecco",garnish:"passion",tone:["#ffa012","#f0500a"],rooms:[["#c79bff","#5c33b0"],["#ff7ac0","#ff4fa6"],"#2a1257"],
      taste:"Passion fruit, vanilla and bubbles.",
      story:"Douglas Ankrah created it in London in the early 2000s. He first called it the Maverick Martini, after a club in Cape Town. The new name stuck.",
      mix:{vanilla:45,passoa:15,passion:30,lime:15,syrup:10,prosecco:50},
      steps:[
        ["Shake everything except the prosecco with ice.","vanilla passoa passion lime syrup","shaker ice shake"],
        ["Strain into a chilled coupe.","","serve foam"],
        ["Float half a passion fruit on top.","","garnish"],
        ["Serve the prosecco on the side.","prosecco"]]},
    {name:"Frozen Daiquiri",glass:"margarita",garnish:"lime",tone:["#c9ee7c","#8fcf52"],rooms:[["#78b9ff","#1f4db5"],["#aef3d6","#5fe0b0"],"#0d2a5c"],
      taste:"Rum and lime, cold enough to spoon.",
      story:"Named after a beach in Cuba. In 1930s Havana, El Floridita blended it with ice, and Hemingway became its most famous regular.",
      mix:{rum:60,lime:30,syrup:20,crushed:1},
      steps:[
        ["Put everything in a blender, ice last.","rum lime syrup crushed","blender"],
        ["Blend until smooth and thick.","","blend"],
        ["Spoon into the glass.","","serve"],
        ["Add a lime wheel.","","garnish"]]},
    {name:"Spicy Margarita",glass:"rocks",garnish:"jalapeno",salt:true,tone:["#e6ec62","#9dbb22"],rooms:[["#ff9e66","#c03812"],["#ff9a72","#ff7548"],"#4d1c08"],
      taste:"Bright lime, tequila and slow heat.",
      story:"A dancer, a socialite and several bars all claim the first margarita. The chilli came much later. The salt is there to make the lime taste brighter.",
      mix:{tequila:50,triplesec:20,lime:25,agave:10,jalapeno:3},
      steps:[
        ["Salt the rim of the glass.","","salt"],
        ["Muddle the jalapeño with the lime and agave in a shaker.","jalapeno lime agave","shaker stir"],
        ["Add the rest and shake hard with ice.","tequila triplesec","ice shake"],
        ["Strain over fresh ice and add a jalapeño slice.","","serve ice garnish"]]},
    {name:"Negroni",glass:"rocks",garnish:"orange",tone:["#ff2f14","#a3001f"],rooms:[["#ffb08a","#cf341b"],["#ffd23f","#ffb400"],"#3a0f2a"],
      taste:"Bitter, sweet and bold in equal parts.",
      story:"Florence, around 1919. Count Camillo Negroni asks for his Americano with gin instead of soda water. Or so the story goes.",
      mix:{gin:30,campari:30,vermouth:30},
      steps:[
        ["Stir everything over ice in a mixing glass for 20 seconds.","gin campari vermouth","mixing ice stir"],
        ["Strain over fresh ice.","","serve ice"],
        ["Finish with a slice of orange.","","garnish"]]},
    {name:"Old Fashioned",glass:"rocks",garnish:"orange",tone:["#f28a1c","#a33f08"],rooms:[["#7ba3e6","#1c3a78"],["#9dd0ff","#5aaeff"],"#14264f"],
      taste:"Bourbon, barely dressed up.",
      story:"In 1806 a cocktail meant spirit, sugar, water and bitters. As bars got fancier, people asked for theirs the old-fashioned way.",
      mix:{bourbon:60,syrup:5,bitters:2},
      steps:[
        ["Stir the syrup and bitters together in a mixing glass.","syrup bitters","mixing stir"],
        ["Add the bourbon and ice, then stir slowly until cold.","bourbon","ice stir"],
        ["Strain over fresh ice.","","serve ice"],
        ["Finish with orange.","","garnish"]]},
    {name:"Espresso Martini",glass:"martini",garnish:"beans",tone:["#6a3518","#220d05"],rooms:[["#cf9c70","#6e3f22"],["#fff0d0","#f7d49a"],"#3a2212"],
      taste:"Rich coffee with a thick, creamy top.",
      story:"Soho, London, in the 1980s. Dick Bradsell said a young model asked for something to wake her up. The coffee machine was right next to him.",
      mix:{vodka:50,coffee:30,espresso:30,syrup:10},
      steps:[
        ["Brew the espresso fresh and pour it into a shaker.","espresso","shaker"],
        ["Shake everything very hard with ice, to build the foam.","vodka coffee syrup","ice shake"],
        ["Strain quickly into a chilled glass.","","serve foam"],
        ["Top with three coffee beans.","","garnish"]]},
    {name:"Mojito",glass:"highball",garnish:["lime","mint"],tone:["#c8f25a","#3fae4c"],rooms:[["#8fe6c0","#0d7355"],["#7fe0ff","#35c3f7"],"#063f3a"],
      taste:"Mint, lime and a long, cool fizz.",
      story:"Havana's great cooler. Some trace it to El Draque, a 16th-century remedy of cane spirit, lime and mint named after Francis Drake.",
      mix:{rum:50,lime:25,syrup:20,mint:8,soda:60},
      steps:[
        ["Gently press the mint with the lime and syrup.","mint lime syrup","stir"],
        ["Add the rum and fill with ice.","rum","ice"],
        ["Top with soda and stir once.","soda","stir"],
        ["Finish with a sprig of mint.","","garnish"]]}
  ];

  // Steps for a drink nobody has written down, in the order a bartender would work.
  function method(mix,glass) {
    const has = (...ids) => ids.some(id => mix[id]), steps = [], ice = glasses[glass].ice && !mix.crushed ? "ice" : "";
    const left = new Set(Object.keys(mix)), take = ids => ids.filter(id => left.delete(id)).join(" ");
    const herbs = [mix.mint && "mint",mix.jalapeno && "jalapeño"].filter(Boolean).join(" and ");
    const bubbles = [mix.soda && "soda",mix.prosecco && "prosecco"].filter(Boolean).join(" and ");
    const rest = () => take([...left].filter(id => id !== "soda" && id !== "prosecco")), all = herbs ? "the rest" : "everything", main = bubbles ? `${all} except the bubbles` : all;
    if (herbs) steps.push([`Gently muddle the ${herbs}${has("lime","lemon","syrup","agave") ? " with the citrus and syrup" : ""}.`,take(["mint","jalapeno","lime","lemon","syrup","agave"]),`${mix.crushed ? "blender" : "shaker"} stir`]);
    if (mix.crushed) steps.push([`Put ${main} in a blender with the crushed ice.`,rest(),"blender"],["Blend until smooth.","","blend"],[`Pour into a ${glasses[glass].name}.`,"","serve"]);
    else {
      if (mix.egg) steps.push([`Dry shake ${main} without ice for 15 seconds.`,rest(),"shaker shake foam"],["Add ice and shake hard until cold.","","ice shake"]);
      else if (has("lime","lemon","passion","espresso")) steps.push([`Shake ${main} with ice.`,rest(),"shaker ice shake"]);
      else if ([...left].some(id => id !== "soda" && id !== "prosecco")) steps.push([`Stir ${main} over ice${herbs ? "" : " in a mixing glass"} for 30 seconds.`,rest(),`${herbs ? "shaker" : "mixing"} ice stir`]);
      steps.push([`Strain into a ${glasses[glass].name}${ice ? " over fresh ice" : ""}.`,"",`serve ${ice} foam`]);
    }
    if (bubbles) steps.push([`Top with ${bubbles}.`,take(["soda","prosecco"])]);
    steps.push(["Garnish and serve.","","garnish"]);
    return steps;
  }
  // What people see when a drink is shared: "Let's make a Negroni!" and "30 ml Gin | 30 ml Campari".
  const invite = name => `Let's make ${classics.some(c => c.name === name) ? (/^[aeiou]/i.test(name) ? "an " : "a ") : ""}${name.replace(/^My drink( \d+)?$/,"my drink")}!`;
  const one = {leaves:"leaf",dashes:"dash",slices:"slice",cups:"cup"};
  const pours = mix => Object.entries(mix).map(([id,n]) => {
    const {name,unit} = ingredients[id], u = n === 1 && one[unit] || unit;
    return unit === "leaves" || unit === "slices" ? `${n} ${name.toLowerCase()} ${u}` : `${n} ${u} ${name}`;
  }).join(" | ");

  return {shelf,ingredients,glasses,vessels,classics,method,invite,pours};
})();
