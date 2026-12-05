# CareerSim character motion review

The side-profile review prioritizes Manager Elena, Sales Colleague, the Cafe Owner and the Product Analyst. Boss Richard and the Bakery customer are included in the same motion tests. The headset and phone personas have no on-screen body animation.

## Critique by clip

| Motion | What the original clips showed | Refinement and remaining checks |
| --- | --- | --- |
| `Idle_Stand` | The highlighted characters had a rounded back in profile. Rigid toe angles made the feet look like they were hovering. | Reshape the four upper-back and neck meshes more strongly, keep the face closer to its natural angle and plant the shoe soles. |
| `Idle_Sit` | Several heads and shoulders sat forward, and the palms hovered high above the thighs. | Set a calmer torso angle, lower the hands and calibrate against the soles. Align the pelvis with the final chair surface during scene integration. |
| `Walk` | Both feet lifted off the floor. The first revision also carried the hips low with both knees visibly bent. | Swing the thighs forward and back. Support the pelvis with a mostly extended leg and lift the swing shoe just enough to clear the floor. |
| `Walk_Fast` | The longer reach exaggerated the forward lean and floating gait. The first revision still looked crouched. | Use a quicker cycle with a longer front-to-back stride, planted support phases and less knee flex. Match the office waypoint speed to the clip. |
| `Point_Both_Hands` | The two hands spread and reached unevenly, and the opening pose was already different from idle. | Use a shared pointing direction, give the second hand support with an open palm and restore the idle pose at both ends. |
| `Point_Right` | The right hand pointed mostly straight ahead. The left arm flared at rest. | Aim diagonally to the character's right and keep the free hand close to its natural hanging position. |
| `Fix_Clothes` | The fists floated in front of the collar and the head tipped unevenly. The largest starting wrist displacement was over 36 cm. | Use the fitted chest surface as the contact reference, shorten the tug and give the right and left hands a small offset. Garment folds remain static. |
| `Scratch_Head` | The reach lifted past the target on some rigs. The head rotated as the hand reached it. | Lock the head, torso, legs and free arm in the standing pose. Animate the right arm and hand alone to reach, rub and lower. |
| Crossed arms | The forearms extended through or beyond the imagined hold, and one hand was visibly presented toward the viewer. | Removed at the user's request. The simulator now uses explanatory gestures for those cues. |
| `Hands_On_Hips` | Both elbows spread wide, with fingers curled in the air on thinner outfits. | Derive the reach from the rig's hip width, lower the elbows and use a relaxed hand. Contact can vary with outfit thickness. |
| `Talk_Gesture` | An open pose was already active on the first frame, with a maximum distance of about 44 cm from the resting wrists. | Ease into a smaller, asymmetric emphasis gesture and finish back at the standing pose. |
| `Talk_Excited` | The wider opening was abrupt, about 56 cm away from the idle wrists on the largest transition. | Keep the excited variant larger than normal talk and reduce the lateral sweep and end jump. |
| `Nod_Agree` | The arms opened while the head nodded, including at the entry and exit. | Keep the hands down and make the two head dips less exaggerated. |
| `Shake_Head_No` | The hand briefly made a stop sign. That competed with the head shake. | Use a readable left-right head motion with a still body. |
| `Wave_Greeting` | The alternating wrist sweep was broad, with sampled steps of about 20 cm. | Reduce the swing radius and shoulder lift. Keep the greeting distinct with the palm raised. |
| `Facepalm_Sigh` | The palm could cross the face and the chest bent deeply for the duration. | Follow the posed forehead, leave clearance for the fingers and reduce the bow. Glasses sizing remains a character-specific contact constraint. |
| `Thumbs_Up_Praise` | The hand faced mostly forward and down, which made the thumb harder to read in profile. | Lift and turn the wrist gently so the thumb silhouette reads better. |
| `Look_Watch_Impatient` | The wrist crossed too far toward the centre and the head looked away from it. | Bring the wrist closer to its own side and direct the gaze toward it. A physical watch is a scene prop. |
| `Carry_Laptop` | The arms spread too far apart, making the carry pose look like an open explanation. | Bring the grip width down and stabilize both hands. Attach and check the actual laptop against the hand anchors in the office. |
| `Plug_HDMI` | The upper back bent sharply and both hands pushed toward a generic target. | Reduce upper-back flexion, support the left hand and keep an abbreviated right-hand insertion. The actual cable socket and connector require scene alignment. |
| `Walk_Carry_Laptop` | The original library only supported holding the laptop while stationary. Reusing Walk drops the hands out of the grip. | Reuse the normal walking foot cycle with both hands at the waist-level carry anchors. The tester moves a laptop with the animated wrists. |
| `Walk_Fast_Carry_Laptop` | The same gap applied at the faster pace. | Keep the same laptop grip and use the quicker leg cycle. Reduce torso rotation so the grip stays together. |

## Verification on the exported assets

- Chrome loaded all six GLBs and six VRMs. The audit sampled each of the 22 clips at 33 points across the timeline, for 264 combinations. I reviewed the front and side contact sheets and compared the repeated stride phases and the four priority profiles.
- All 15 one-shot motion clips matched the standing pose at the sampled start and end on both formats. The largest standing sole offset fell from about 5.0 cm to 1.9 cm. The remaining offset comes from the difference between the skinned shoe surface and the renderer's floor reference.
- During both walking paces, the support knee stayed at or below 17 degrees of flexion. The swing knee peaked at 28.6 degrees and lateral foot travel stayed below 2 mm. Both soles were never simultaneously more than 2.5 cm above the test floor in the sampled frames. The largest lowest-shoe offset fell from 9.6 cm to 2.1 cm for Walk and from 11.5 cm to 2.1 cm for Walk_Fast.
- The first scratch revision kept the head still but left fingers pointing up. The new pose aims the index, middle, ring and little fingers toward separate points on the temple. All four pointed inward throughout the sampled scratching interval on all six avatars in both formats. The head and free wrist measured zero movement. The largest sampled scratching wrist step was 19.6 cm, down from 30.9 cm in the original. Hair thickness still affects how deeply the fingertips appear to touch.
- The carry variants held their grip width within 3.4 mm over the loop. I played the Sales avatar with the preview laptop and verified that the Stop motion button returned it to standing. The office needs to select the clip using its movement state and attach its own laptop. Chair, cable, and watch contact also depend on the office props.
- Manager, Sales, Cafe and Product Analyst received individual upper-back and shoulder corrections. The Analyst and Cafe also received a correction to the coat silhouette below the waist. Their coats retain drape and some folds are still visible during motion.

## Conversation playback check

- The storyboard consumes an action from its dialogue payload and updates its own character directives during speech. Its scene builder creates procedural arm poses, head motion and jaw motion. The staged scene uses those placeholder rigs and its own `/api/npc/respond` route.
- The CareerSim hardcoded opening lines carry explicit actions. Elena uses `Point_Both_Hands` in Sales and `Wave_Greeting` in Product Analyst. The Sales colleague uses `Fix_Clothes` for the analyst handoff. The preview plays these on the loaded avatars.
- The tester uses the rigged GLB and VRM assets through `/api/ai/chat`. It plays a valid action when the reply includes one and names the played clip in the transcript. If the reply omits an action, the transcript shows that outcome. Phone characters speak without a scene avatar.
- In the tester, set Boss to 1 m and Manager to 2 m with the partition open. Ask Boss to point with both hands. The transcript shows actual playback, measured distances, the listeners on your turn and the listeners on Boss's turn. Repeat with Manager at 15 m or the partition closed.
- In a live test Boss played `Point_Both_Hands` and told the player where to leave the report. Manager heard both sides and recalled the question and the desk when asked. The hearing API admitted an unblocked listener at 14.999 m, excluded one at 15 m and blocked one behind a closed partition.
