import { registerRootComponent } from 'expo';

import * as SplashScreen from 'expo-splash-screen';
import App from './App';

// a abertura animada começa igual à tela do Android: a troca é seca. Com o esmaecer padrão, o logo parado aparecia por cima do que já se mexe
SplashScreen.setOptions({ duration: 0 });

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
registerRootComponent(App);
