// Everything MIX & MATCH pours. To add a classic, add one entry to `classics`.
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
    coupe:{name:"coupe",holds:135},
    martini:{name:"martini glass",holds:165},
    rocks:{name:"rocks glass",holds:215,ice:75},
    highball:{name:"highball",holds:270,ice:70},
    margarita:{name:"margarita glass",holds:255}
  };

  const classics = [
    {name:"Manhattan",glass:"coupe",garnish:"cherry",look:"Rosewood",taste:"Strong, smooth and a little spicy.",
      mix:{rye:50,vermouth:20,bitters:1},
      steps:["Stir everything over ice for 30 seconds.","Strain into a chilled coupe.","Drop in a cherry."]},
    {name:"French Connection",glass:"rocks",look:"Copper",taste:"Warm cognac with sweet almond.",
      mix:{cognac:35,amaretto:35},
      steps:["Fill a rocks glass with ice.","Pour in the cognac, then the amaretto.","Stir gently."]},
    {name:"Amaretto Sour",glass:"rocks",garnish:"lemon",look:"Mulberry",taste:"Almond and lemon under a silky foam.",
      mix:{amaretto:45,bourbon:20,lemon:30,syrup:5,egg:15},
      steps:["Dry shake everything without ice for 15 seconds, to build the foam.","Add ice and shake hard until cold.","Strain over fresh ice.","Finish with a lemon wheel."]},
    {name:"Pornstar Martini",glass:"coupe",garnish:"passion",look:"Aubergine",taste:"Passion fruit, vanilla and bubbles.",
      mix:{vanilla:45,passoa:15,passion:30,lime:15,syrup:10,prosecco:50},
      steps:["Shake everything except the prosecco with ice.","Strain into a chilled coupe.","Float half a passion fruit on top.","Serve the prosecco on the side."]},
    {name:"Frozen Daiquiri",glass:"margarita",garnish:"lime",look:"Midnight",taste:"Rum and lime, cold enough to spoon.",
      mix:{rum:60,lime:30,syrup:20,crushed:1},
      steps:["Put everything in a blender, ice last.","Blend until smooth and thick.","Spoon into the glass.","Add a lime wheel."]},
    {name:"Spicy Margarita",glass:"rocks",garnish:"jalapeno",salt:true,look:"Orchard",taste:"Bright lime, tequila and slow heat.",
      mix:{tequila:50,triplesec:20,lime:25,agave:10,jalapeno:3},
      steps:["Salt the rim of the glass.","Muddle the jalapeño with the lime and agave.","Add the rest and shake hard with ice.","Strain over fresh ice and add a jalapeño slice."]},
    {name:"Negroni",glass:"rocks",garnish:"orange",look:"Ember",taste:"Bitter, sweet and bold in equal parts.",
      mix:{gin:30,campari:30,vermouth:30},
      steps:["Pour everything over ice in the glass.","Stir for 20 seconds.","Finish with a slice of orange."]},
    {name:"Old Fashioned",glass:"rocks",garnish:"orange",look:"Amber",taste:"Bourbon, barely dressed up.",
      mix:{bourbon:60,syrup:5,bitters:2},
      steps:["Stir the syrup and bitters together in the glass.","Add the bourbon and ice.","Stir slowly until cold.","Finish with orange."]},
    {name:"Espresso Martini",glass:"martini",garnish:"beans",look:"Parchment",taste:"Rich coffee with a thick, creamy top.",
      mix:{vodka:50,coffee:30,espresso:30,syrup:10},
      steps:["Brew the espresso fresh.","Shake everything very hard with ice, to build the foam.","Strain quickly into a chilled glass.","Top with three coffee beans."]},
    {name:"Mojito",glass:"highball",garnish:"mint",look:"Pine",taste:"Mint, lime and a long, cool fizz.",
      mix:{rum:50,lime:25,syrup:20,mint:8,soda:60},
      steps:["Gently press the mint with the lime and syrup.","Add the rum and fill with ice.","Top with soda and stir once.","Finish with a sprig of mint."]}
  ];

  // Steps for a drink nobody has written down, in the order a bartender would work.
  function method(mix,glass) {
    const has = (...ids) => ids.some(id => mix[id]), steps = [], ice = glasses[glass].ice && !mix.crushed;
    const herbs = [mix.mint && "mint",mix.jalapeno && "jalapeño"].filter(Boolean).join(" and ");
    const bubbles = [mix.soda && "soda",mix.prosecco && "prosecco"].filter(Boolean).join(" and ");
    const rest = bubbles ? "everything except the bubbles" : "everything";
    if (herbs) steps.push(`Gently muddle the ${herbs}${has("lime","lemon","syrup","agave") ? " with the citrus and syrup" : ""}.`);
    if (mix.crushed) steps.push(`Blend ${rest} with the crushed ice until smooth.`,`Pour into a ${glasses[glass].name}.`);
    else {
      if (mix.egg) steps.push(`Dry shake ${rest} without ice for 15 seconds.`,"Add ice and shake hard until cold.");
      else if (has("lime","lemon","passion","espresso")) steps.push(`Shake ${rest} with ice.`);
      else steps.push(`Stir ${rest} over ice for 30 seconds.`);
      steps.push(`Strain into a ${glasses[glass].name}${ice ? " over fresh ice" : ""}.`);
    }
    if (bubbles) steps.push(`Top with ${bubbles}.`);
    return steps;
  }
  return {shelf,ingredients,glasses,classics,method};
})();
