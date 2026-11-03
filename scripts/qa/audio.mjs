export async function runAudioQa({engineCall,button,click,ready,until,record,report}) {
  const assert=(condition,message)=>{if(!condition)throw new Error(message);};
  const snapshot=await engineCall('l8.snapshot');
  const expected=[['Title',false],['Überprüfung α.png',false],['Tracking fixture.mp4',false],['QA audio.wav',true],['Audio nested',true]];
  await record('audio switches follow real source capability for image, silent video, WAV and nested composition',async()=>{
    for(const[name,audio]of expected){
      const layer=snapshot.comp.layers.find(layer=>layer.name===name);assert(layer&&layer.hasAudio===audio,`Wrong audio metadata for ${name}`);
      const control=[...document.querySelectorAll('button')].find(item=>item.getAttribute('aria-label')===`Audio: ${name}`);
      assert(control&&control.disabled===!audio,`Wrong audio switch availability for ${name}`);
      assert(control.getAttribute('aria-pressed')===String(audio),`Wrong audio state for ${name}`);
    }
    await report({sourceAudio:snapshot.comp.layers.map(layer=>({name:layer.name,hasAudio:layer.hasAudio,audioOnly:layer.audioOnly}))});
  });
  for(const name of ['QA audio.wav','Audio nested'])await record(`actual audio switch for ${name} is undoable`,async()=>{
    const layer=snapshot.comp.layers.find(layer=>layer.name===name);
    click(button(`Audio: ${name}`));await ready();
    assert((await engineCall('l8.snapshot')).comp.layers.find(item=>item.id===layer.id).switches.audio===false,'Audio switch did not mute');
    click(button('Rückgängig'));await ready();
    await until(()=>button(`Audio: ${name}`).getAttribute('aria-pressed')==='true');
    assert((await engineCall('l8.snapshot')).comp.layers.find(item=>item.id===layer.id).switches.audio===true,'Audio undo did not restore');
  });
}
