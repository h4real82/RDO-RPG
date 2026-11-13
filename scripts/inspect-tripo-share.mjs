async function run() {
  const url = 'https://studio.tripo3d.ai/3d-model/34d42d96-2d72-422b-841d-497d3b87c7dc?utm_campaign=3d_model&invite_code=5W8QQ5';
  console.log('Fetching:', url);
  const res = await fetch(url, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
    }
  });
  console.log('Status:', res.status);
  const html = await res.text();
  console.log('Length:', html.length);
  
  // Look for glb/fbx/obj/json/api urls
  const glbMatches = html.match(/https:\/\/[^"'\s\\]+\.(?:glb|gltf|fbx|obj|bin)/gi);
  console.log('GLB matches:', glbMatches);

  // Look for next_data or json state
  const nextData = html.match(/<script id="__NEXT_DATA__"[^>]*>([^<]+)<\/script>/);
  if (nextData) {
    try {
      const data = JSON.parse(nextData[1]);
      console.log('NextData props:', JSON.stringify(data.props, null, 2).slice(0, 1500));
    } catch(e) {
      console.log('Error parsing next data:', e.message);
    }
  } else {
    console.log('No __NEXT_DATA__');
  }

  // Look for any tripo api urls
  const apiMatches = html.match(/https:\/\/[^"'\s\\]+tripo[^"'\s\\]+/gi);
  console.log('Tripo URLs in html:', apiMatches?.slice(0, 10));
}

run().catch(console.error);

