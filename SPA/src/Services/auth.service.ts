import { Injectable } from '@angular/core';
import { Router, NavigationExtras } from '@angular/router';
import { Observable, Subject, from, throwError } from 'rxjs';
import { map, mergeMap } from 'rxjs/operators';
// import { OAuthService } from 'angular-oauth2-oidc';
import { Utilities } from 'src/Utilities/Utilities';
import { LocalStoreManager } from './local-store-manager.service';
import { ConfigurationService } from './configuration.service';
import { User } from 'src/Types/user';
import { AuthStorage } from './auth.storage';
import { JwtHelper } from 'src/Utilities/jwt-helper';
import { AccessToken } from 'src/Types/access-token';
import { PermissionValues } from 'src/Types/permission';
import { DBkeys } from 'src/Utilities/db-keys';
import { AuthOpenIdProviders } from './auth.openId.provider';

// import { LocalStoreManager } from './local-store-manager.service';
// import { AuthStorage } from './auth-storage';
// import { ConfigurationService } from './configuration.service';
// import { DBkeys } from './db-keys';
// import { JwtHelper } from './jwt-helper';
// import { Utilities } from './utilities';
// import { AccessToken } from '../models/access-token.model';
// import { User } from '../models/user.model';
// import { PermissionValues } from '../models/permission.model';

@Injectable({providedIn: 'root'})
export class AuthService {
  private readonly _discoveryDocUrl: string = '/.well-known/openid-configuration';

  private get discoveryDocUrl() { return this.configurations.tokenUrl + this._discoveryDocUrl; }
  public get baseUrl() { return this.configurations.baseUrl; }
  public get loginUrl() { return this.configurations.loginUrl; }
  public get homeUrl() { return this.configurations.homeUrl; }

  public loginRedirectUrl: string;
  public logoutRedirectUrl: string;

  public reLoginDelegate: () => void;

  private previousIsLoggedInCheck = false;
  private _loginStatus = new Subject<boolean>();

  constructor(
    private router: Router,
    // private oauthService: OAuthService,
    private configurations: ConfigurationService,
    private localStorage: LocalStoreManager) {

    this.initializeLoginStatus();
  }

  private initializeLoginStatus() {
    this.localStorage.getInitEvent().subscribe(() => {
      this.reevaluateLoginStatus();
    });
  }

  gotoPage(page: string, preserveParams = true) {

    const navigationExtras: NavigationExtras = {
      queryParamsHandling: preserveParams ? 'merge' : '', preserveFragment: preserveParams
    };

    this.router.navigate([page], navigationExtras);
  }

  gotoHomePage() {
    this.router.navigate([this.homeUrl]);
  }

  redirectLoginUser() {
    const redirect = this.loginRedirectUrl && this.loginRedirectUrl != '/' && this.loginRedirectUrl != ConfigurationService.defaultHomeUrl ? this.loginRedirectUrl : this.homeUrl;
    this.loginRedirectUrl = null;

    const urlParamsAndFragment = Utilities.splitInTwo(redirect, '#');
    const urlAndParams = Utilities.splitInTwo(urlParamsAndFragment.firstPart, '?');

    const navigationExtras: NavigationExtras = {
      fragment: urlParamsAndFragment.secondPart,
      queryParams: Utilities.getQueryParamsFromString(urlAndParams.secondPart),
      queryParamsHandling: 'merge'
    };

    this.router.navigate([urlAndParams.firstPart], navigationExtras);
  }

  redirectLogoutUser() {
    const redirect = this.logoutRedirectUrl ? this.logoutRedirectUrl : this.loginUrl;
    this.logoutRedirectUrl = null;

    this.router.navigate([redirect]);
  }

  redirectForLogin() {
    this.loginRedirectUrl = this.router.url;
    this.router.navigate([this.loginUrl]);
  }

  reLogin() {
    if (this.reLoginDelegate) {
      this.reLoginDelegate();
    } else {
      this.redirectForLogin();
    }
  }

  refreshLogin(): Observable<User> {
    return null;
    // if (this.oauthService.discoveryDocumentLoaded) {
    //   return from(this.oauthService.refreshToken()).pipe(
    //     map(() => this.processLoginResponse(this.oauthService.getAccessToken(), this.rememberMe)));
    // } else {
    //   this.configureOauthService(this.rememberMe);
    //   return from(this.oauthService.loadDiscoveryDocument(this.discoveryDocUrl)).pipe(mergeMap(() => this.refreshLogin()));
    // }
  }

  login(userName: string, password: string, rememberMe?: boolean) {
    this.preLogin(rememberMe);

    // return from(this.oauthService.loadDiscoveryDocument(this.discoveryDocUrl)).pipe(mergeMap(() => {
    //   return from(this.oauthService.fetchTokenUsingPasswordFlow(userName, password)).pipe(
    //     map(() => this.processLoginResponse(this.oauthService.getAccessToken(), rememberMe))
    //   );
    // }));
  }
  loginExternal(provider: string, token: Object, grantType: string, rememberMe?: boolean) {
    this.preLogin(rememberMe);
    
    // return from(this.oauthService.loadDiscoveryDocument(this.discoveryDocUrl)).pipe(mergeMap(() => {
    //   return from(this.oauthService.fetchTokenUsingGrant(grantType, {
    //     // client_id : [your_client_id],
    //     // scopes : [your_scopes],
    //     // grant_type : grantType,
    //     // client_secret : AuthOpenIdProviders.PROVIDERS.find(p => p.name === provider).clientId,
    //     provider : provider, 
    //     token  : token

    //   })).pipe(
    //     map(() => this.processLoginResponse(this.oauthService.getAccessToken(), rememberMe))
    //   );
    // }));
  }


  private preLogin(rememberMe: boolean){
    if (this.isLoggedIn) {
      this.logout();
    }

    this.configureOauthService(rememberMe);
  }

  private configureOauthService(rememberMe?: boolean) {
    // this.oauthService.issuer = this.baseUrl;
    // this.oauthService.clientId = 'quickapp_spa';
    // this.oauthService.scope = 'openid email phone profile roles';// quickapp_api;
    // this.oauthService.skipSubjectCheck = true;
    // this.oauthService.dummyClientSecret = 'not_used';

    AuthStorage.RememberMe = rememberMe;
  }


  private processLoginResponse(accessToken: string, rememberMe: boolean) {

    if (accessToken == null) {
      throw new Error('accessToken cannot be null');
    }

    const jwtHelper = new JwtHelper();
    const decodedAccessToken = jwtHelper.decodeToken(accessToken) as AccessToken;

    const permissions: PermissionValues[] = Array.isArray(decodedAccessToken.permission) ? decodedAccessToken.permission : [decodedAccessToken.permission];

    if (!this.isLoggedIn) {
      this.configurations.import(decodedAccessToken.configuration);
    }

    const user = new User(
      decodedAccessToken.sub,
      decodedAccessToken.name,
      decodedAccessToken.fullname,
      decodedAccessToken.email,
      decodedAccessToken.jobtitle,
      decodedAccessToken.phone_number,
      Array.isArray(decodedAccessToken.role) ? decodedAccessToken.role : [decodedAccessToken.role]);
    user.isEnabled = true;

    this.saveUserDetails(user, permissions, rememberMe);

    this.reevaluateLoginStatus(user);

    return user;
  }

  private saveUserDetails(user: User, permissions: PermissionValues[], rememberMe: boolean) {
    if (rememberMe) {
      this.localStorage.savePermanentData(permissions, DBkeys.USER_PERMISSIONS);
      this.localStorage.savePermanentData(user, DBkeys.CURRENT_USER);
    } else {
      this.localStorage.saveSyncedSessionData(permissions, DBkeys.USER_PERMISSIONS);
      this.localStorage.saveSyncedSessionData(user, DBkeys.CURRENT_USER);
    }

    this.localStorage.savePermanentData(rememberMe, DBkeys.REMEMBER_ME);
  }

  logout(): void {
    this.localStorage.deleteData(DBkeys.USER_PERMISSIONS);
    this.localStorage.deleteData(DBkeys.CURRENT_USER);

    this.configurations.clearLocalChanges();
    // this.oauthService.logOut(true);

    this.reevaluateLoginStatus();
  }

  private reevaluateLoginStatus(currentUser?: User) {
    const user = currentUser || this.localStorage.getDataObject<User>(DBkeys.CURRENT_USER);
    const isLoggedIn = user != null;

    if (this.previousIsLoggedInCheck != isLoggedIn) {
      setTimeout(() => {
        this._loginStatus.next(isLoggedIn);
      });
    }

    this.previousIsLoggedInCheck = isLoggedIn;
  }

  getLoginStatusEvent(): Observable<boolean> {
    return this._loginStatus.asObservable();
  }

  get currentUser(): User {

    const user = this.localStorage.getDataObject<User>(DBkeys.CURRENT_USER);
    this.reevaluateLoginStatus(user);

    return user;
  }

  get userPermissions(): PermissionValues[] {
    return this.localStorage.getDataObject<PermissionValues[]>(DBkeys.USER_PERMISSIONS) || [];
  }

  get accessToken(): string {
    return "";
    // return this.oauthService.getAccessToken();
  }

  get accessTokenExpiryDate(): Date {
    return null;
    // return new Date(this.oauthService.getAccessTokenExpiration());
  }

  get isSessionExpired(): boolean {
    if (this.accessTokenExpiryDate == null) {
      return true;
    }

    return this.accessTokenExpiryDate.valueOf() <= new Date().valueOf();
  }

  get refreshToken(): string {
    return "";
    // return this.oauthService.getRefreshToken();
  }

  get isLoggedIn(): boolean {
    return this.currentUser != null;
  }

  get rememberMe(): boolean {
    return this.localStorage.getDataObject<boolean>(DBkeys.REMEMBER_ME) == true;
  }
}

