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
      lime:ml("Lime juice","#c9e27a",25,.8), lemon:ml("Lemon juice","#f7e06a",25,.8), passion:ml("Passion fruit purée","#f7a521",30,1.6),
      espresso:ml("Espresso","#2e1609",30,2), mint:piece("Mint","#4fae5a",8,"leaves"), jalapeno:piece("Jalapeño","#5da63c",3,"slices")
    },
    "Finish": {
      syrup:ml("Sugar syrup","#f6efdc",10), agave:ml("Agave syrup","#e5b865",10,.5), bitters:piece("Angostura bitters","#7d2b17",2,"dashes",1,6),
      egg:ml("Egg white","#fbf3df",15,.5), soda:ml("Soda water","#e8f4f7",60,.1), prosecco:ml("Prosecco","#f4e3a1",50,.3),
      crushed:piece("Crushed ice","#e9f5fb",1,"cups",110,60)
    }
  };
  const ingredients = Object.assign({},...Object.values(shelf));

  // Profiles are [height, radius] pairs. The bowl holds the drink, the foot does not.
  const stem = top => [[0,.92],[.05,.86],[.12,.2],[.25,.075],[top-.1,.075],[top,.12]];
  const glasses = {
    coupe:{name:"coupe",foot:stem(1.45),bowl:[[1.45,.1],[1.52,.5],[1.68,.95],[1.95,1.32],[2.25,1.47],[2.5,1.5]],holds:125},
    martini:{name:"martini glass",foot:stem(1.5),bowl:[[1.5,.08],[2.95,1.62]],holds:160},
    rocks:{name:"rocks glass",foot:[[0,1.02],[.22,1.07]],bowl:[[.24,1.04],[2.5,1.3]],holds:175,ice:75},
    highball:{name:"highball",foot:[[0,.78],[.2,.8]],bowl:[[.22,.78],[3.3,.92]],holds:255,ice:70},
    margarita:{name:"margarita glass",foot:stem(1.3),bowl:[[1.3,.1],[1.36,.5],[1.6,.72],[1.95,.78],[2.08,1.12],[2.3,1.48],[2.65,1.64]],holds:245}
  };

  const classics = [
    {name:"Manhattan",glass:"coupe",garnish:"cherry",look:["Rosewood","weave"],
      mix:{rye:50,vermouth:20,bitters:1},how:"Stir over ice, then strain into a chilled coupe. Finish with a cherry."},
    {name:"French Connection",glass:"rocks",look:["Copper","lines"],
      mix:{cognac:35,amaretto:35},how:"Pour both over ice in a rocks glass and stir gently."},
    {name:"Amaretto Sour",glass:"rocks",garnish:"lemon",look:["Apricot","dots"],
      mix:{amaretto:45,bourbon:20,lemon:30,syrup:5,egg:15},how:"Shake without ice, shake again with ice, then strain over fresh ice. Add a lemon wheel."},
    {name:"Pornstar Martini",glass:"coupe",garnish:"passion",look:["Aubergine","grid"],
      mix:{vanilla:45,passoa:15,passion:30,lime:15,syrup:10,prosecco:50},how:"Shake all but the prosecco with ice and strain. Float half a passion fruit and serve the prosecco on the side."},
    {name:"Frozen Daiquiri",glass:"margarita",garnish:"lime",look:["Midnight","dots"],
      mix:{rum:60,lime:30,syrup:20,crushed:1},how:"Blend until smooth and spoonable. Add a lime wheel."},
    {name:"Spicy Margarita",glass:"rocks",garnish:"jalapeno",salt:true,look:["Orchard","weave"],
      mix:{tequila:50,triplesec:20,lime:25,agave:10,jalapeno:3},how:"Muddle the jalapeño, shake with ice, and strain over fresh ice in a salt-rimmed glass."},
    {name:"Negroni",glass:"rocks",garnish:"orange",look:["Ember","grid"],
      mix:{gin:30,campari:30,vermouth:30},how:"Stir over ice in the glass. Finish with a slice of orange."},
    {name:"Old Fashioned",glass:"rocks",garnish:"orange",look:["Amber","lines"],
      mix:{bourbon:60,syrup:5,bitters:2},how:"Stir slowly over one large piece of ice. Finish with orange."},
    {name:"Espresso Martini",glass:"martini",garnish:"beans",look:["Parchment","dots"],
      mix:{vodka:50,coffee:30,espresso:30,syrup:10},how:"Shake hard with ice for a thick foam, then strain. Top with three coffee beans."},
    {name:"Mojito",glass:"highball",garnish:"mint",look:["Pine","lines"],
      mix:{rum:50,lime:25,syrup:20,mint:8,soda:60},how:"Press the mint with the lime and syrup, add rum and ice, then top with soda."}
  ];
  return {shelf,ingredients,glasses,classics};
})();
