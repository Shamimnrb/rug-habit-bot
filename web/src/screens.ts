// Registers each screen with the router.
import { screens } from './main';
import { loomScreen } from './screens/loom';
import { renderNewRug } from './screens/newRug';
import { renderRugs } from './screens/rugs';
import { renderSettings } from './screens/settings';
import { renderDashboard } from './screens/dashboard';
import { renderEditRug } from './screens/editRug';
import { renderGallery } from './screens/gallery';

screens.rugs = (root) => renderRugs(root);
screens.loom = (root, route) => { if (route.screen === 'loom') loomScreen(root, route.id, route.weave); };
screens.new = (root) => renderNewRug(root);
screens.settings = (root) => renderSettings(root);
screens.dashboard = (root) => renderDashboard(root);
screens.gallery = (root) => renderGallery(root);
screens.edit = (root, route) => { if (route.screen === 'edit') renderEditRug(root, route.id); };
