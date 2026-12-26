export function loadTeamAvatars() {
  document.querySelectorAll('#about .team-profile').forEach((profile) => {
    const image = profile.querySelector('img');
    if (image.hasAttribute('src')) return;

    const avatar = new URL(profile.href);
    // GitHub resolves the username to the account's current avatar.
    avatar.pathname += '.png';
    avatar.searchParams.set('size', '200');
    image.onload = () => { image.hidden = false; };
    image.onerror = () => {
      image.hidden = true;
      image.removeAttribute('src');
    };
    image.src = avatar.href;
  });
}
