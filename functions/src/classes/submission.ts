import {
  DocumentSnapshot,
  getFirestore,
  Timestamp,
} from 'firebase-admin/firestore';
import {
  AudialAttempt,
  MusicPlatform,
  Song,
  Submission as SubmissionType,
  Location,
} from '../types';
import User from './user';

const db = getFirestore();

export default class Submission implements SubmissionType {
  id: SubmissionType['id'];
  number: SubmissionType['number'];
  late: SubmissionType['late'];
  song: Song;
  time: SubmissionType['time'];
  audial: SubmissionType['audial'];
  user: SubmissionType['user'];
  location: SubmissionType['location'];
  lateTime: SubmissionType['lateTime'];
  comments: SubmissionType['comments'];
  userId: SubmissionType['userId'];
  currentlyListening?: SubmissionType['currentlyListening'];
  caption?: SubmissionType['caption'];
  likes: SubmissionType['likes'];

  constructor(
    id: SubmissionType['id'] = '',
    number?: SubmissionType['number'],
    song?: SubmissionType['song'],
    audial?: SubmissionType['audial'],
    location?: SubmissionType['location'],
    late?: SubmissionType['late'],
    time?: SubmissionType['time'],
    lateTime?: SubmissionType['lateTime'],
    comments?: SubmissionType['comments'],
    currentlyListening?: SubmissionType['currentlyListening'],
    caption?: SubmissionType['caption'],
    likes?: SubmissionType['likes'],
    user?: User
  ) {
    this.id = id;
    this.number = number || -1;
    this.song = song || ({} as Song);
    this.audial = audial || ({ attempts: -1 } as AudialAttempt);
    this.location = location || ({} as Location);
    this.late = late || false;
    this.time = time || new Date();
    this.lateTime = lateTime || new Date();
    this.comments = comments || [];
    this.currentlyListening = currentlyListening;
    this.caption = caption;
    this.likes = likes || [];
    this.user = {
      id: user?.id || '',
      username: user?.public.username || '',
      musicPlatform: user?.public.musicPlatform || MusicPlatform.spotify,
    };
    this.userId = user?.id || '';
  }

  public get json(): SubmissionType {
    return {
      id: this.id,
      number: this.number,
      song: this.song,
      audial: this.audial,
      location: this.location,
      late: this.late,
      time: new Date(this.time),
      lateTime: new Date(this.lateTime),
      comments: this.comments,
      user: this.user,
      userId: this.user?.id || '',
      currentlyListening: this.currentlyListening,
      caption: this.caption,
      likes: this.likes,
    };
  }

  public static async getCurrentCount() {
    return (await db.collection('misc').doc('notifications').get()).get(
      'count'
    );
  }

  public static async canCreate(
    userId: string,
    notificationsSnapshot: DocumentSnapshot
  ): Promise<boolean> {
    const currentSubmissionCount = notificationsSnapshot.get('count');
    const submissionsRef = db.collection('submissions');
    const existingSubmission = await submissionsRef
      .where('userId', '==', userId)
      .where('number', '==', currentSubmissionCount)
      .get();
    return existingSubmission.empty;
  }

  public static calculateCurrentTimeData(
    notificationsSnapshot: DocumentSnapshot
  ): {
    late: boolean;
    time: Date;
    lateTime: Date;
  } {
    const notificationTimestamp = notificationsSnapshot.get(
      'time'
    ) as Timestamp;
    const notificationTime = notificationTimestamp.toDate();
    let late = false;
    let lateTime = new Date();
    if (notificationTime > new Date()) {
      // the current date is before the current notification time, so we use the previous time.
      const prevTime = (
        notificationsSnapshot.get('prevTime') as Timestamp
      ).toDate();
      const difference = new Date().getTime() - prevTime.getTime(); // This will give difference in milliseconds
      const resultInMinutes = Math.round(difference / (60 * 1000));
      if (resultInMinutes > 5) {
        late = true;
        lateTime = new Date(new Date().getTime() - prevTime.getTime());
      }
    } else {
      // the current date is after the current notification time
      const difference = new Date().getTime() - notificationTime.getTime(); // This will give difference in milliseconds
      const resultInMinutes = Math.round(difference / (60 * 1000));
      if (resultInMinutes > 5) {
        late = true;
        lateTime = new Date(new Date().getTime() - notificationTime.getTime());
      }
    }

    // create and store the submission
    return { late, time: new Date(), lateTime };
  }
}
