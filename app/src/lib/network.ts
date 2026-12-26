import { ResponseType, type NetworkResponse } from '$lib/types/friendsfm';
import { spotifyAuthCode } from './user';
import ky from 'ky';
import { FirebaseAnalytics } from '@capacitor-firebase/analytics';
import { errorToast } from '$lib/util';
import { Dialog } from '@capacitor/dialog';
import { FirebaseAuthentication } from '@capacitor-firebase/authentication';
import { endSession, session } from './session';
import { get } from 'svelte/store';
import { goto } from '$app/navigation';
import { authenticateWithSpotify } from './spotify';

export default class Network {
  private spotifySet = false;

  public async queryFirebase(
    endpoint: string,
    body: object = {},
    attempts: number = 0
  ): Promise<any> {
    // generate url
    const url = this.firebaseUrl(endpoint);
    // register with analytics
    FirebaseAnalytics.logEvent({ name: 'request', params: { url } });
    // make request
    let res: Response | undefined;
    try {
      res = await ky.post(url, {
        headers: {
          Authentication:
            'Bearer ' + (await FirebaseAuthentication.getIdToken()).token,
        },
        body: JSON.stringify(body),
      });
    } catch (e: any) {
      if (e.message.includes('No user is signed in.')) {
        await endSession();
        return goto('/intro/login');
      }
      res = e.response;
    }
    if (res) return this.handleApiResponse(res);

    if (attempts < 1) {
      console.log('no network response received. retrying');
      return this.queryFirebase(endpoint, body, attempts + 1);
    }
    errorToast({
      content: "Can't reach FriendsFM. Check your connection and try again.",
    });
    return false;
  }

  private async handleApiResponse(res: Response): Promise<any> {
    const json: NetworkResponse = await res.json();

    switch (Math.floor(res.status / 100)) {
      case 2: // 2xx - success
        if (json?.type === ResponseType.error) {
          errorToast({ content: `Error: ${json.error}` });
        }
        //    console.log(
        //      `${res.status} Success. \nError: ${json?.error}\nStatus Text: ${res.statusText}`
        //   );
        break;
      case 3: // 3xx - redirection
        console.log(
          `${res.status} Redirection: ${json?.message}\nError: ${json?.error}\nStatus Text: ${res.statusText}`
        );
        break;
      case 4: // 4xx - client error
        if (!get(session).loggedIn) break; // user not logged in
        switch (res.status) {
          case 400:
            errorToast({ content: json.message });
            break;
          case 401:
            errorToast({
              content: 'Authentication Error. Please sign in again.',
            });
            goto('/intro/login');
            break;
          case 403:
            errorToast({
              content: 'Forbidden. You do not have access to this resource.',
            });
            break;
          case 404:
            errorToast({
              content: 'Not found. The requested item does not exist.',
            });
            break;
          default:
            errorToast({
              content:
                'Application Error. Please try again, or contact the developers for support.',
            });
            break;
        }
        console.log(
          `${res.status} Client Error: ${json?.message}\nError: ${json?.error}\nStatus Text: ${res.statusText}`
        );
        break;
      case 5: // 5xx - server error
        errorToast({
          content:
            'Something went wrong. Please try again, or contact the developers for support.',
        });
        console.log(
          `${res.status} Server Error: ${json?.message}\nError: ${json?.error}\nStatus Text: ${res.statusText}`
        );
        break;
      default: // unknown code
        break;
    }
    // handle specific error messages
    await this.messageSpecificHandling(json);

    // update analytics
    FirebaseAnalytics.logEvent({
      name: 'response',
      params: {
        status: res.status,
        statusText: res.statusText,
        error: json.error,
      },
    });

    // return false if we have an error
    return json.type === ResponseType.success ? json?.message : false;
  }

  private async messageSpecificHandling(json: NetworkResponse) {
    if (!json || !json.message || typeof json.message != 'string') return;
    // handle Authentication errors
    if (
      json.message === 'User does not exist.' ||
      json.error?.includes('Firebase ID token has been revoked') ||
      json.error === 'client_auth_error'
    ) {
      await endSession();
      goto('/intro/login');
    }
    // handle spotify errors
    if (
      json.message.includes('Spotify 403 Forbidden') ||
      json.message.includes('Spotify now playing error.') ||
      json.message.includes('Spotify token refresh error')
    ) {
      const { value } = await Dialog.confirm({
        title: 'Spotify® Authentication',
        message:
          'You need to re-authenticate with Spotify® to proceed. Continue?',
      });
      if (value) {
        this.spotifySet = false;
        await authenticateWithSpotify();
        spotifyAuthCode.subscribe(() => {
          if (!this.spotifySet) {
            this.spotifySet = true;
          }
        });
      }
    }
  }

  private firebaseUrl(endpoint: string): string {
    if (import.meta.env.DEV) {
      return `http://127.0.0.1:5001/friendsfm/us-central1/${endpoint}`;
    } else {
      return `https://${endpoint}-tprlxlzyxq-uc.a.run.app`;
    }
  }
}
