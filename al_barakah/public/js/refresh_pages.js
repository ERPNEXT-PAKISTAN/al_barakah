// Clear the older cached Page definition once so Desk fetches the current layout.
try {
    localStorage.removeItem('_page:abc-multi-material-transfer');
    localStorage.removeItem('_page:abc-material-transfers');
} catch (error) {
    // Storage may be unavailable; Desk can still fetch the page normally.
}
