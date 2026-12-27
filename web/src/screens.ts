// Registers each screen with the router.
import { screens } from './main';
import { loomScreen } from './screens/loom';
import { renderNewRug } from './screens/newRug';
import { renderRugs } from './screens/rugs';
import { renderSettings } from './screens/settings';
import { renderDashboard } from './screens/dashboard';
import { renderEditRug } from './screens/editRug';
import { renderGallery } from './screens/gallery';
import { renderJoin } from './screens/join';
import { renderFeedback } from './screens/feedback';
import { renderStoreroom } from './screens/storeroom';

screens.rugs = (root) => renderRugs(root);
screens.loom = (root, route) => { if (route.screen === 'loom') loomScreen(root, route.id, route.weave); };
screens.new = (root, route) => renderNewRug(root, route.screen === 'new' && !!route.group);
screens.join = (root, route) => { if (route.screen === 'join') renderJoin(root, route.code); };
screens.settings = (root) => renderSettings(root);
screens.feedback = (root) => renderFeedback(root);
screens.storeroom = (root) => renderStoreroom(root);
screens.dashboard = (root) => renderDashboard(root);
screens.gallery = (root) => renderGallery(root);
screens.edit = (root, route) => { if (route.screen === 'edit') renderEditRug(root, route.id); };
