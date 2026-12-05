// Registers each screen with the router.
import { screens } from './main';
import { loomScreen } from './screens/loom';

screens.loom = (root, route) => { if (route.screen === 'loom') loomScreen(root, route.id); };
