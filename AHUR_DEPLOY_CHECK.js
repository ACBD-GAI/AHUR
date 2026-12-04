(async () => {
  const paths = ['/admin.html', '/ahr-shared.js', '/index.html'];
  const results = await Promise.all(paths.map(async path => {
    const response = await fetch(path + '?deploycheck=' + Date.now(), { cache: 'no-store' });
    const text = await response.text();
    return {
      file: path,
      status: response.status,
      containsRetiredTableName: /technician_profiles/i.test(text),
      bytes: new Blob([text]).size
    };
  }));
  console.table(results);
  const bad = results.filter(x => x.status !== 200 || x.containsRetiredTableName);
  if (bad.length) console.error('DEPLOYMENT NOT CLEAN: replace the root files and redeploy.', bad);
  else console.log('DEPLOYMENT CHECK PASSED: active portal files contain no technician_profiles reference.');
  return results;
})();
